import { test } from "node:test";
import assert from "node:assert/strict";
import { activityPoints, dailySteps, dailyTotals, foldDuplicates, isCounted, scoreActivities, stepPoints, stepsToGoal, streak, sumPoints, type ActivityInput } from "../src/lib/scoring";
import { addDays } from "../src/lib/time";
import { GOAL, normalizeActivityType, rulesFor } from "../src/lib/activities";

const ACTIVE_DAY_POINTS = GOAL.gojoe;

const act = (over: Partial<ActivityInput>): ActivityInput => ({
  id: Math.random().toString(36).slice(2),
  userId: "u1",
  source: "strava",
  type: "run",
  startTime: new Date("2026-12-14T12:00:00Z"),
  durationSec: 1800,
  distanceM: 5000,
  localDate: "2026-12-14",
  ...over,
});

test("a 5 km run scores 5 / 0.95 points", () => {
  assert.equal(activityPoints(act({})).points, 5.3);
});

test("a treadmill run without distance scores by minutes", () => {
  assert.equal(activityPoints(act({ distanceM: null, durationSec: 1800 })).points, 5); // 30 min / 6
});

test("sessions under 2 minutes score nothing", () => {
  assert.equal(activityPoints(act({ type: "strength", durationSec: 90, distanceM: null })).points, 0);
});

test("per-session caps apply", () => {
  const r = activityPoints(act({ type: "ride", distanceM: 250_000, durationSec: 30_000 }));
  assert.equal(r.points, 60);
  assert.equal(r.capped, true);
  assert.equal(r.rawPoints, 83.3);
});

test("strength scores 1 point per 10 minutes", () => {
  assert.equal(activityPoints(act({ type: "strength", distanceM: null, durationSec: 45 * 60 })).points, 4.5);
});

test("steps: 1 point per 1,315, capped at 20 a day", () => {
  assert.equal(stepPoints(13_150), 10);
  assert.equal(stepPoints(60_000), 20);
  assert.equal(stepPoints(0), 0);
});

test("the same run from Strava and Apple Health counts once, Strava wins", () => {
  const s = act({ id: "s", source: "strava" });
  const a = act({ id: "a", source: "apple", startTime: new Date("2026-12-14T12:00:20Z"), durationSec: 1790, distanceM: 5050 });
  const scored = scoreActivities([a, s]);
  const byId = Object.fromEntries(scored.map((x) => [x.activity.id, x]));
  assert.equal(byId.s.duplicateOf, null);
  assert.equal(byId.a.duplicateOf, "s");
  assert.equal(byId.a.points, 0);
});

test("back-to-back workouts from different sources both count", () => {
  const s = act({ id: "s", source: "strava" });
  const a = act({ id: "a", source: "apple", type: "strength", distanceM: null, startTime: new Date("2026-12-14T12:31:00Z") });
  const scored = scoreActivities([a, s]);
  assert.ok(scored.every((x) => x.duplicateOf === null));
});

test("one gym session written to Apple Health by two apps counts once, as the named activity", () => {
  // Real Marrow payload shape: the watch's generic "Workout" and a gym app's "Strength", 59 s apart.
  const generic = act({ id: "g", source: "apple", type: "other", distanceM: 145, durationSec: 2714, startTime: new Date("2026-12-14T10:57:00Z") });
  const named = act({ id: "n", source: "apple", type: "strength", distanceM: 145, durationSec: 2718, startTime: new Date("2026-12-14T10:57:59Z") });
  const r = scoreActivities([generic, named]);
  assert.equal(r.find((x) => x.activity.id === "n")!.duplicateOf, null);
  assert.equal(r.find((x) => x.activity.id === "g")!.duplicateOf, "n");
  assert.equal(r.find((x) => x.activity.id === "g")!.points, 0);
});

test("two back-to-back sessions from the same app both count", () => {
  const s1 = act({ id: "1", source: "apple" });
  const s2 = act({ id: "2", source: "apple", type: "strength", distanceM: null, startTime: new Date("2026-12-14T12:31:00Z") });
  assert.ok(scoreActivities([s1, s2]).every((x) => x.duplicateOf === null));
});

test("other people's workouts are never treated as duplicates", () => {
  const s = act({ id: "s", userId: "u1" });
  const a = act({ id: "a", userId: "u2", source: "apple" });
  assert.ok(scoreActivities([s, a]).every((x) => x.duplicateOf === null));
});

test("steps from phone and watch don't add up: the bigger source wins", () => {
  const days = dailySteps([
    { userId: "u1", localDate: "2026-12-14", sourceKey: "android:com.sec.android.app.shealth", count: 4000 },
    { userId: "u1", localDate: "2026-12-14", sourceKey: "android:com.sec.android.app.shealth", count: 3000 },
    { userId: "u1", localDate: "2026-12-14", sourceKey: "android:com.google.android.apps.fitness", count: 6500 },
  ]);
  assert.equal(days.get("u1")!.get("2026-12-14"), 7000);
});

test("double points: one person's points count twice, after the caps", () => {
  const swimmer = "u2";
  const rows = [
    act({ id: "a", distanceM: 5000 }),
    act({ id: "b", userId: swimmer, distanceM: 5000 }),
    act({ id: "b2", userId: swimmer, source: "apple", distanceM: 5000 }),
    act({ id: "c", userId: swimmer, localDate: "2026-12-15", startTime: new Date("2026-12-15T12:00:00Z"), distanceM: 200_000 }),
  ];
  const plain = scoreActivities(rows);
  const doubled = new Set([swimmer]);
  const scored = scoreActivities(rows, doubled);
  const of = (list: typeof scored, id: string) => list.find((s) => s.activity.id === id)!;
  assert.equal(of(scored, "a").points, of(plain, "a").points);
  assert.equal(of(scored, "b").points, of(plain, "b").points * 2);
  assert.equal(of(scored, "b2").points, 0); // the second copy of a workout still earns nothing
  assert.equal(of(plain, "c").capped, true);
  assert.equal(of(scored, "c").points, of(plain, "c").points * 2);

  const steps = dailySteps(["u1", swimmer].map((userId) => ({ userId, localDate: "2026-12-16", sourceKey: "x", count: 100_000 })));
  const totals = dailyTotals(scored, steps, doubled);
  assert.equal(totals.get("u1")!.get("2026-12-16")!.total, 20);
  assert.equal(totals.get(swimmer)!.get("2026-12-16")!.total, 40);
  assert.equal(totals.get(swimmer)!.get("2026-12-16")!.steps, 100_000); // steps themselves stay as walked
});

test("double points: the steps left today are exactly enough", () => {
  for (const activityPoints of [0, 1.2, 3.8, 4.8]) {
    const need = stepsToGoal(0, activityPoints, true);
    const total = (n: number) => dailyTotals([], new Map([["u1", new Map([["2026-12-14", n]])]]), new Set(["u1"])).get("u1")!.get("2026-12-14")!.total + activityPoints;
    assert.ok(total(need) >= ACTIVE_DAY_POINTS - 1e-9, `${need} steps are enough with ${activityPoints}`);
    assert.ok(total(need - 1) < ACTIVE_DAY_POINTS - 1e-9, `${need - 1} steps are too few with ${activityPoints}`);
  }
  assert.equal(stepsToGoal(0, 5, true), 0);
  assert.ok(stepsToGoal(0, 0, true) < stepsToGoal(0, 0));
});

test("daily totals, sums and streaks", () => {
  const scored = scoreActivities([
    act({ id: "r1", localDate: "2026-12-13", startTime: new Date("2026-12-13T12:00:00Z") }),
    act({ id: "r2", localDate: "2026-12-14" }),
  ]);
  const steps = dailySteps([{ userId: "u1", localDate: "2026-12-12", sourceKey: "x", count: 2630 }]);
  const totals = dailyTotals(scored, steps).get("u1")!;
  assert.equal(totals.get("2026-12-12")!.total, 2);
  assert.equal(totals.get("2026-12-13")!.total, 5.3);
  assert.equal(sumPoints(totals, "2026-12-13", "2026-12-31"), 10.6);
  // 12th has only 2 points (< 5), so the streak is 13th + 14th.
  assert.equal(streak(totals, "2026-12-14", addDays), 2);
  // Streak survives until the end of today even before today's workout.
  assert.equal(streak(totals, "2026-12-15", addDays), 2);
  assert.equal(streak(totals, "2026-12-16", addDays), 0);
  // Days before the competition don't count towards its streak.
  assert.equal(streak(totals, "2026-12-14", addDays, "2026-12-14"), 1);
});

test("activity names from every app map to the right kind", () => {
  const cases: [unknown, string][] = [
    ["Run", "run"],
    ["TrailRun", "run"],
    ["running", "run"],
    ["Outdoor Run", "run"],
    ["Indoor Run", "run"],
    ["RUNNING_TREADMILL", "run"],
    [56, "run"],
    ["Ride", "ride"],
    ["Outdoor Cycle", "ride"],
    ["VirtualRide", "virtual_ride"],
    ["WeightTraining", "strength"],
    ["Traditional Strength Training", "strength"],
    ["Functional Strength Training", "strength"],
    ["High Intensity Interval Training", "hiit"],
    ["Walk", "walk"],
    ["Outdoor Walk", "walk"],
    ["Yoga", "yoga"],
    ["Cricket", "cricket"],
    ["Badminton", "badminton"],
    ["Swim", "swim"],
    ["Pool Swim", "swim"],
    ["Hike", "hike"],
    ["Elliptical", "cardio"],
    ["something unheard of", "other"],
  ];
  for (const [raw, want] of cases) assert.equal(normalizeActivityType(raw), want, `normalizeActivityType(${JSON.stringify(raw)})`);
});

test("hand-added sessions are never merged with synced ones by clock time", () => {
  const synced = act({ id: "s", source: "apple", type: "run" });
  const manual = act({ id: "m", source: "manual", type: "strength", distanceM: null });
  const r = scoreActivities([synced, manual]);
  assert.equal(r.find((x) => x.activity.id === "m")!.duplicateOf, null);
  assert.equal(r.find((x) => x.activity.id === "s")!.duplicateOf, null);
});

test("a workout sent by several apps is listed once, with where the copies came from", () => {
  const scored = scoreActivities([
    act({ id: "s", source: "strava" }),
    act({ id: "a", source: "apple" }),
    act({ id: "later", source: "strava", startTime: new Date("2026-12-14T20:00:00Z") }),
  ]);
  const listed = foldDuplicates(scored);
  assert.deepEqual(listed.map((x) => x.activity.id).sort(), ["later", "s"]);
  assert.deepEqual(listed.find((x) => x.activity.id === "s")!.copies, ["apple"]);
  assert.deepEqual(listed.find((x) => x.activity.id === "later")!.copies, []);
  // Folding only tidies the list. The points stay what they were.
  assert.equal(listed.reduce((n, x) => n + x.points, 0), scored.reduce((n, x) => n + x.points, 0));
});

test("the steps we say are missing are exactly enough for the day to count", () => {
  const counts = (steps: number, activityPoints: number) => Math.round((activityPoints + stepPoints(steps)) * 10) / 10 >= ACTIVE_DAY_POINTS;
  for (let tenths = 0; tenths <= 60; tenths++) {
    for (let walked = 0; walked <= 8000; walked += 173) {
      const more = stepsToGoal(walked, tenths / 10);
      assert.ok(counts(walked + more, tenths / 10), `${more} more steps after ${walked} with ${tenths / 10} points is not enough`);
      if (more > 0) assert.ok(!counts(walked + more - 1, tenths / 10), `${more} more steps after ${walked} with ${tenths / 10} points is too many`);
    }
  }
});

/* ---------- The simple rules, for competitions from 2027 on ---------- */

const D = "2027-01-04";
const did = (type: string, minutes: number, over: Partial<ActivityInput> = {}) =>
  act({ type, durationSec: minutes * 60, distanceM: null, localDate: D, startTime: new Date(`${D}T12:00:00Z`), source: "manual", ...over });
/** One person's day under the simple rules: their workouts and steps, scored as the Board does. */
function simpleDay(workouts: ActivityInput[], walked: number, double = false) {
  const steps = new Map([["u1", new Map([[D, walked]])]]);
  const doubled = new Set(double ? ["u1"] : []);
  const scored = scoreActivities(workouts, doubled, "simple", steps);
  return { scored, day: dailyTotals(scored, steps, doubled, "simple").get("u1")!.get(D)! };
}

test("a competition keeps the rules of the year it started in", () => {
  assert.equal(rulesFor("2026-12-13"), "gojoe");
  assert.equal(rulesFor("2027-01-01"), "simple");
});

test("simple rules: steps count from 3,000 on, 1 point per 1,000", () => {
  assert.deepEqual([0, 2999, 3000, 4000, 6500, 10_000].map((n) => stepPoints(n, "simple")), [0, 0, 0, 1, 3.5, 7]);
  assert.equal(stepPoints(60_000, "simple"), 20);
});

test("simple rules: 5 minutes of any exercise earn a point, and distance doesn't matter", () => {
  for (const type of ["strength", "run", "other", "cricket", "ride"]) assert.equal(activityPoints(did(type, 30, { distanceM: 9000 }), "simple").points, 6);
  assert.equal(activityPoints(did("strength", 1.5), "simple").points, 0);
  // A watch that measured 16 metres for a 13-minute walk used to earn nothing.
  assert.equal(activityPoints(did("walk", 13, { distanceM: 16 }), "simple").points, 1.3);
});

test("simple rules: a walk counts once, through the steps or by its minutes", () => {
  const bySteps = simpleDay([did("walk", 40)], 10_000);
  assert.equal(bySteps.day.total, 7);
  assert.equal(bySteps.scored[0].points, 0);
  assert.equal(bySteps.scored[0].inSteps, true);
  assert.ok(isCounted(bySteps.scored[0]), "it still shows in the list of workouts");

  const byMinutes = simpleDay([did("walk", 40), did("hike", 20), did("strength", 20)], 4500);
  assert.deepEqual([byMinutes.day.activityPoints, byMinutes.day.footPoints, byMinutes.day.stepPoints, byMinutes.day.total], [10, 6, 0, 10]);

  // A run is harder than its steps, so it counts beside them.
  assert.equal(simpleDay([did("run", 30)], 6000).day.total, 9);
});

test("simple rules: a day stops at 20, and its parts add up to it", () => {
  for (const [workouts, walked] of [
    [[did("football", 127)], 10_339],
    [[did("hike", 201)], 10_354],
    [[did("strength", 60), did("hiit", 45)], 29_433],
    [[did("walk", 300), did("strength", 125)], 5000],
  ] as [ActivityInput[], number][]) {
    const { day, scored } = simpleDay(workouts, walked);
    assert.equal(day.total, 20);
    assert.equal(Math.round((scored.reduce((n, s) => n + s.points, 0) + day.stepPoints) * 10) / 10, 20);
    assert.ok(scored.some((s) => s.capped) || day.stepPoints === 20);
  }
});

test("simple rules: double points count every step and minute twice, before the bar and the limit", () => {
  assert.equal(simpleDay([], 1500, true).day.total, 0);
  assert.equal(simpleDay([], 3000, true).day.total, 3);
  assert.equal(simpleDay([did("yoga", 15)], 0, true).day.total, 6);
  assert.equal(simpleDay([did("walk", 13)], 1000, true).day.total, 2.6);
  assert.equal(simpleDay([did("yoga", 90)], 9000, true).day.total, 20);
});

test("simple rules: a copy of a workout from a second app earns nothing", () => {
  const a = did("run", 30, { id: "s", source: "strava" });
  const b = did("run", 30, { id: "a", source: "apple" });
  assert.equal(simpleDay([a, b], 0).day.total, 6);
});

test("simple rules: 3 points keep a streak, and the steps we say are missing are exactly enough", () => {
  const days = dailyTotals([], new Map([["u1", new Map([["2027-01-01", 6000], ["2027-01-02", 7000], ["2027-01-03", 5000]])]]), undefined, "simple").get("u1")!;
  assert.equal(streak(days, "2027-01-02", addDays, "", GOAL.simple), 2);
  assert.equal(streak(days, "2027-01-04", addDays, "", GOAL.simple), 0);
  for (const double of [false, true]) {
    for (const minutes of [0, 1.5, 4, 7, 11, 14]) {
      for (let walked = 0; walked <= 7000; walked += 137) {
        for (const stroll of [0, 12]) {
          const workouts = [...(minutes ? [did("strength", minutes)] : []), ...(stroll ? [did("walk", stroll)] : [])];
          const { day } = simpleDay(workouts, walked, double);
          if (day.total >= GOAL.simple) continue;
          const more = stepsToGoal(walked, day.activityPoints - (day.footPoints ?? 0), double, "simple");
          assert.ok(more > 0, "a day short of the goal always says how many steps are missing");
          assert.ok(simpleDay(workouts, walked + more, double).day.total >= GOAL.simple, `${more} more after ${walked} is not enough`);
          assert.ok(simpleDay(workouts, walked + more - 1, double).day.total < GOAL.simple, `${more} more after ${walked} is too many`);
        }
      }
    }
  }
});

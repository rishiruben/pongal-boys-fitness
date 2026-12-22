import { test } from "node:test";
import assert from "node:assert/strict";
import { chartDates, dailyPoints, dateRange, fillParts, momentAt, niceStep, replayClock, rival, runningTotals, spread, standingsAt, sumDays, totalAt, trackLanes } from "../src/lib/race";
import { dayDeed, teamDeed } from "../src/lib/deeds";
import { gapLine } from "../src/lib/format";
import { sumPoints, type DayTotal } from "../src/lib/scoring";

const days = (points: Record<string, number>) => new Map<string, DayTotal>(Object.entries(points).map(([date, total]) => [date, { date, total, activityPoints: total, steps: 0, stepPoints: 0 }]));

test("a date range includes both ends and crosses the new year", () => {
  const all = dateRange("2026-12-13", "2027-01-14");
  assert.equal(all.length, 33);
  assert.equal(all[0], "2026-12-13");
  assert.equal(all[19], "2027-01-01");
  assert.equal(all[32], "2027-01-14");
  assert.deepEqual(dateRange("2026-12-14", "2026-12-13"), []);
});

test("a short competition is charted whole, a long one shows the latest days", () => {
  assert.equal(chartDates("2026-12-13", "2027-01-14", "2026-12-21").length, 33);
  const early = chartDates("2026-01-01", "2026-12-31", "2026-01-05");
  assert.deepEqual([early.length, early[0]], [42, "2026-01-01"]);
  const middle = chartDates("2026-01-01", "2026-12-31", "2026-06-15");
  assert.deepEqual([middle.length, middle[41]], [42, "2026-06-22"]);
  const over = chartDates("2026-01-01", "2026-12-31", "2027-03-01");
  assert.deepEqual([over.length, over[41]], [42, "2026-12-31"]);
});

test("the last frame of a replay equals the Board's totals", () => {
  const start = "2026-12-13";
  const end = "2027-01-14";
  const raced = dateRange(start, "2026-12-16");
  const people = [
    { name: "Arjun", days: days({ "2026-12-12": 9, "2026-12-13": 5.3, "2026-12-15": 7.1, "2026-12-16": 0.1 }) },
    // Already the 17th where Rishi is.
    { name: "Rishi", days: days({ "2026-12-13": 4.7, "2026-12-14": 3.3, "2026-12-16": 6.6, "2026-12-17": 2.2 }) },
    { name: "Vikram", days: undefined },
  ];
  const lanes = people.map((p) => ({ name: p.name, totals: runningTotals(dailyPoints(p.days, raced, end)) }));
  const board = people.map((p) => sumPoints(p.days, start, end));
  for (const s of standingsAt(lanes, raced.length)) assert.equal(s.total, board[s.index]);
  assert.deepEqual(standingsAt(lanes, raced.length).map((s) => [people[s.index].name, s.rank]), [["Rishi", 1], ["Arjun", 2], ["Vikram", 3]]);
  // After day one Arjun was in front.
  assert.equal(people[standingsAt(lanes, 1)[0].index].name, "Arjun");
});

test("you're measured against the next person up, or the runner-up when you lead", () => {
  const people = [
    { id: "s", name: "Suresh", rankTotal: 3 },
    { id: "k", name: "Karthik", rankTotal: 1 },
    { id: "a", name: "Arjun", rankTotal: 1 },
  ];
  assert.equal(rival(people, "s")?.name, "Karthik");
  assert.equal(rival(people, "k")?.name, "Arjun");
  assert.equal(rival(people, "a")?.name, "Karthik");
  assert.equal(rival([people[0]], "s"), undefined);
});

test("ties share a rank, skip the next one and keep the lanes in place", () => {
  const lanes = [{ totals: [0, 2] }, { totals: [0, 5] }, { totals: [0, 5] }];
  assert.deepEqual(standingsAt(lanes, 1).map((s) => [s.index, s.rank]), [[1, 1], [2, 1], [0, 3]]);
  assert.deepEqual(standingsAt(lanes, 0).map((s) => [s.index, s.rank]), [[0, 1], [1, 1], [2, 1]]);
});

test("a team's days are its members' days added up", () => {
  assert.deepEqual(sumDays([[0.1, 5], [0.2, 0], [1]], 2), [1.3, 5]);
  assert.deepEqual(sumDays([], 2), [0, 0]);
});

test("the gap between two people reads as words", () => {
  assert.equal(gapLine(10.3, 13.5, "Arjun"), "3.2 points behind Arjun");
  assert.equal(gapLine(6, 5, "you"), "1 point ahead of you");
  assert.equal(gapLine(5, 5, "you"), "level with you");
});

test("marks fill in order and never past full", () => {
  assert.deepEqual(fillParts(2.5, 4), [1, 1, 0.5, 0]);
  assert.deepEqual(fillParts(9, 2), [1, 1]);
});

test("a total part-way through a day sits between the two days", () => {
  assert.equal(totalAt([0, 10, 14], 1.5), 12);
  assert.equal(totalAt([0, 10, 14], 2), 14);
  assert.equal(totalAt([0, 10, 14], 9), 14);
  assert.equal(totalAt([0], 0), 0);
});

test("lines sit a round number of points apart", () => {
  assert.deepEqual([3, 22, 40, 105, 260, 2400].map((span) => niceStep(span, 4.5)), [5, 5, 10, 50, 100, 1000]);
  assert.equal(niceStep(0, 4.5), 5);
  assert.equal(niceStep(Number.NaN, 4.5), 5);
});

test("a full track keeps the leader, you and the people closest to you", () => {
  const all = Array.from({ length: 14 }, (_, i) => i);
  assert.deepEqual(trackLanes(all.slice(0, 8), 3, 8), all.slice(0, 8));
  assert.deepEqual(trackLanes(all, 0, 8), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(trackLanes(all, 9, 8), [0, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(trackLanes(all, 13, 8), [0, 7, 8, 9, 10, 11, 12, 13]);
  assert.deepEqual(trackLanes(all, -1, 8), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test("the track's replay runs start to finish, never backwards, and slows down when you pass someone", () => {
  const mine = [0, 2, 12, 20, 30];
  const clock = replayClock(mine, [[0, 8, 10, 24, 28]], 780);
  assert.equal(clock.at(0), 0);
  assert.ok(Math.abs(clock.at(1) - 4) < 1e-9);
  const t = Array.from({ length: 101 }, (_, i) => clock.at(i / 100));
  for (let i = 1; i < t.length; i++) assert.ok(t[i] > t[i - 1]);
  assert.ok(clock.ms > replayClock(mine, [], 780).ms);
});

test("a long race with many overtakes still replays in under 25 seconds", () => {
  const mine = [0, ...Array.from({ length: 60 }, (_, i) => (i + 1) * 10)];
  const rivals = Array.from({ length: 7 }, (_, k) => mine.map((v, i) => v + (i % 2 ? 6 : -6) + k * 0.1));
  assert.ok(replayClock(mine, rivals, 14000 / 60).ms < 25000);
});

test("labels move apart, stay in order and stay inside the chart", () => {
  assert.deepEqual(spread([10, 100], 25, 0, 200), [10, 100]);
  const tight = spread([50, 52, 51], 25, 0, 200);
  assert.deepEqual([tight[2] - tight[0], tight[1] - tight[2]], [25, 25]);
  const low = spread([195, 198, 199], 25, 0, 200);
  assert.deepEqual(low, [150, 175, 200]);
  assert.deepEqual(spread([0, 0], 25, 10, 200), [10, 35]);
});

test("a day's workouts and steps read as one line, biggest first", () => {
  const w = (kindKey: string, distanceM: number | null, durationSec: number, points: number) => ({ kindKey, distanceM, durationSec, points });
  assert.deepEqual(dayDeed([w("strength", null, 2700, 4.5), w("run", 5000, 1700, 5.3), w("run", 3940, 1300, 4.1)], 5121), { kind: "run", text: "Running 8.9 km, Gym 45 min, 5,121 steps" });
  assert.deepEqual(dayDeed([], 900), { kind: null, text: "900 steps" });
  assert.deepEqual(dayDeed([], 0), { kind: null, text: "" });
});

test("a team's day names who scored, best first", () => {
  assert.deepEqual(teamDeed([{ name: "Rishi", points: 3.9 }, { name: "Pradeep", points: 0 }, { name: "Arjun", points: 15.4 }]), { kind: null, text: "Arjun 15.4, Rishi 3.9" });
});

test("a moment of the race matches the standings of that day", () => {
  const lanes = [[0, 5, 20], [0, 10, 14], [0, 10, 12]];
  assert.deepEqual(momentAt(lanes, 2), { t: 2, day: 1, totals: [20, 14, 12], today: [15, 4, 2], order: [0, 1, 2], places: [1, 2, 3] });
  assert.deepEqual(momentAt(lanes, 1), { t: 1, day: 0, totals: [5, 10, 10], today: [5, 10, 10], order: [1, 2, 0], places: [3, 1, 1] });
  assert.deepEqual(momentAt(lanes, 1.5).totals, [12.5, 12, 11]);
  // New points being run in only change today.
  assert.deepEqual(momentAt(lanes, 2, [12, 14, 12]).places, [2, 1, 2]);
  assert.deepEqual(momentAt(lanes, 1, [12, 14, 12]).totals, [5, 10, 10]);
  // Before the start there are no days at all.
  assert.deepEqual(momentAt([[0], [0]], 0), { t: 0, day: 0, totals: [0, 0], today: [0, 0], order: [0, 1], places: [1, 1] });
});

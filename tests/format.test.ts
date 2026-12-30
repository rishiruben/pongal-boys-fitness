import assert from "node:assert/strict";
import { test } from "node:test";
import { ACTIVITY_KINDS } from "../src/lib/activities";
import { DOUBLE_LABEL, doubleLine, initials, rateText, shortNames, workoutAmount } from "../src/lib/format";

test("double points are explained under the name the organiser gave them", () => {
  assert.equal(doubleLine("Comeback mode"), "Comeback mode: points count double.");
  assert.equal(doubleLine(DOUBLE_LABEL), "Points count double.");
});

test("the points table states each activity's real rate", () => {
  for (const k of ACTIVITY_KINDS) {
    const text = rateText(k);
    // Timed sports are shown per hour, so each one has to come out as a whole number of points.
    if (k.mode === "duration") assert.ok(Math.abs(60 / k.perPoint - parseInt(text)) < 0.02, `${k.label}: ${text}`);
    else {
      const [, amount, unit] = /^1 per (?:([\d.]+) )?(km|m)$/.exec(text) ?? [];
      assert.equal(Number(amount ?? 1) / (unit === "m" ? 1000 : 1), k.perPoint, `${k.label}: ${text}`);
    }
  }
});

test("everyone's initials are two letters, so short names stay apart", () => {
  assert.deepEqual(["Rishi", "raxen", "Sachin Kumar", "Arjun van Dijk", "K", "  "].map(initials), ["RI", "RA", "SK", "AD", "K", "?"]);
});

test("short names use the first name, and only say more when it's shared", () => {
  assert.deepEqual(shortNames(["Sachin Kumar", "Pranav Achintya", "raxen"]), ["Sachin", "Pranav", "raxen"]);
  assert.deepEqual(shortNames(["Sachin Kumar", "sachin Patel", "Rishi", "Rishi Ruben"]), ["Sachin K", "sachin P", "Rishi", "Rishi R"]);
  assert.deepEqual(shortNames(["Sachin Kumar", "Sachin Kannan"]), ["Sachin Kumar", "Sachin Kannan"]);
});

test("distance is only shown for sports scored by distance", () => {
  const kind = (key: string) => ACTIVITY_KINDS.find((k) => k.key === key)!;
  const text = (key: string, m: number | null, s: number) => workoutAmount(kind(key), m, s).replace(/\u00a0/g, " ");
  assert.equal(text("football", 130, 7620), "2 h 7 min");
  assert.equal(text("run", 8940, 2220), "8.94 km in 37 min");
  assert.equal(text("run", null, 2220), "37 min");
});

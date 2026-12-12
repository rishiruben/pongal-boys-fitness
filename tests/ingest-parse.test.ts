import { test } from "node:test";
import assert from "node:assert/strict";
import { detectFormat, parsePayload } from "../src/lib/ingest-parse";

const NY = "America/New_York";
const now = new Date("2026-12-14T20:00:00Z"); // 15:00 in New York

test("iOS Shortcut: a bare step count lands on today", () => {
  const r = parsePayload({ steps: "8,421" }, NY, now);
  assert.equal(r.format, "simple");
  assert.equal(r.source, "apple");
  assert.deepEqual(r.steps, [{ sourceKey: "apple:shortcut", recordKey: "day:2026-12-14", localDate: "2026-12-14", count: 8421 }]);
});

test("iOS Shortcut: a list of days, future dates ignored", () => {
  const r = parsePayload({ days: [{ date: "2026-12-13", steps: 10000 }, { date: "2026-12-14", steps: 5000.6 }, { date: "2026-12-20", steps: 1 }] }, NY, now);
  assert.equal(r.steps.length, 2);
  assert.equal(r.steps[1].count, 5001);
  assert.equal(r.warnings.length, 1);
});

test("Shortcut workout with minutes and km", () => {
  const r = parsePayload({ workouts: [{ type: "Outdoor Run", start: "2026-12-14T07:00:00-05:00", duration_min: 31, distance_km: 5.2 }] }, NY, now);
  assert.equal(r.activities.length, 1);
  const a = r.activities[0];
  assert.equal(a.type, "run");
  assert.equal(a.durationSec, 1860);
  assert.equal(a.distanceM, 5200);
  assert.equal(a.localDate, "2026-12-14");
});

test("HC Webhook (Android): steps per origin and exercise sessions", () => {
  const body = {
    app_version: "1.2.0",
    timezone: "Asia/Kolkata",
    steps: [
      { count: 1200, start_time: "2026-12-14T03:00:00Z", end_time: "2026-12-14T04:00:00Z", metadata: { id: "s1", data_origin: "com.sec.android.app.shealth" } },
      { count: 800, start_time: "2026-12-14T19:00:00Z", end_time: "2026-12-14T20:00:00Z", metadata: { id: "s2", data_origin: "com.sec.android.app.shealth" } },
    ],
    exercise: [
      {
        type: "RUNNING",
        start_time: "2026-12-14T01:00:00Z",
        end_time: "2026-12-14T01:40:00Z",
        distance_meters: 6000,
        metadata: { id: "e1", data_origin: "com.strava" },
      },
    ],
  };
  assert.equal(detectFormat(body), "hcwebhook");
  const r = parsePayload(body, NY, now);
  assert.equal(r.source, "android");
  assert.equal(r.timezone, "Asia/Kolkata");
  assert.equal(r.steps.length, 2);
  assert.equal(r.steps[0].localDate, "2026-12-14");
  // 19:00Z is 00:30 next day in India.
  assert.equal(r.steps[1].localDate, "2026-12-15");
  assert.equal(r.steps[0].sourceKey, "android:com.sec.android.app.shealth");
  const a = r.activities[0];
  assert.equal(a.externalId, "e1");
  assert.equal(a.type, "run");
  assert.equal(a.durationSec, 2400);
  assert.equal(a.distanceM, 6000);
});

test("Health Webhook (iOS) uses the same schema with platform=ios", () => {
  const r = parsePayload({ platform: "ios", steps: [{ count: 500, start_time: "2026-12-14T15:00:00Z", metadata: { id: "x" } }] }, NY, now);
  assert.equal(r.source, "apple");
  assert.equal(r.steps[0].sourceKey, "apple:combined");
});

test("Health Auto Export: step_count metric and workouts", () => {
  const body = {
    data: {
      metrics: [
        { name: "step_count", units: "count", data: [{ qty: 6012.4, date: "2026-12-14 00:00:00 -0500" }] },
        { name: "heart_rate", units: "bpm", data: [{ Avg: 70, date: "2026-12-14 00:00:00 -0500" }] },
      ],
      workouts: [
        {
          id: "W-1",
          name: "Outdoor Walk",
          start: "2026-12-14 07:10:00 -0500",
          end: "2026-12-14 07:55:00 -0500",
          duration: 2700,
          distance: { qty: 3.1, units: "mi" },
          activeEnergyBurned: { qty: 210, units: "kcal" },
        },
      ],
    },
  };
  assert.equal(detectFormat(body), "hae");
  const r = parsePayload(body, NY, now);
  assert.equal(r.steps.length, 1);
  assert.equal(r.steps[0].count, 6012);
  assert.equal(r.steps[0].localDate, "2026-12-14");
  const w = r.activities[0];
  assert.equal(w.type, "walk");
  assert.equal(w.externalId, "W-1");
  assert.equal(Math.round(w.distanceM!), 4989);
  assert.equal(w.localDate, "2026-12-14");
});

test("junk is reported, not crashed on", () => {
  assert.equal(parsePayload("hello", NY, now).format, "unknown");
  assert.equal(parsePayload({ foo: 1 }, NY, now).format, "unknown");
  assert.ok(parsePayload({ foo: 1 }, NY, now).warnings.length > 0);
});

test("Shortcuts quirks: units in the text and lists of numbers", () => {
  assert.equal(parsePayload({ steps: "8421 steps" }, NY, now).steps[0].count, 8421);
  assert.equal(parsePayload({ steps: "1,200\n800" }, NY, now).steps[0].count, 2000);
  const r = parsePayload({ steps: [1200, "800"] }, NY, now);
  assert.equal(r.format, "simple");
  assert.equal(r.steps[0].count, 2000);
  assert.equal(parsePayload({ steps: "lots" }, NY, now).steps.length, 0);
});

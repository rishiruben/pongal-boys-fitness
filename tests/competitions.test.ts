import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseCompetition, dayInfo, isCode, monthOptions, monthRange, phaseOf, pickCode, rangeLabel } from "../src/lib/competition-core";

const comp = (id: string, startDate: string, endDate: string) => ({ competition: { id, startDate, endDate } });

test("phase and day counts", () => {
  const c = { startDate: "2026-12-01", endDate: "2027-01-14" };
  assert.equal(phaseOf(c, "2026-11-30"), "upcoming");
  assert.equal(phaseOf(c, "2026-12-01"), "live");
  assert.equal(phaseOf(c, "2027-01-14"), "live");
  assert.equal(phaseOf(c, "2027-01-15"), "finished");
  assert.deepEqual(dayInfo(c, "2026-12-13"), { phase: "live", totalDays: 45, dayNumber: 13, daysLeft: 32 });
  assert.equal(dayInfo(c, "2026-11-01").dayNumber, 0);
  assert.equal(rangeLabel(c), "Dec 1 – Jan 14");
});

test("codes are 4 digits and avoid ones in use", () => {
  assert.equal(isCode("4827"), true);
  assert.equal(isCode("482"), false);
  assert.equal(isCode("48a7"), false);
  const seq = [4827, 4827, 7];
  let i = 0;
  assert.equal(pickCode(new Set(["4827"]), () => seq[i++]), "0007");
  const all = new Set(Array.from({ length: 9999 }, (_, n) => String(n).padStart(4, "0")));
  assert.equal(pickCode(all, () => 1), "9999");
});

test("calendar months, including the year change", () => {
  assert.deepEqual(monthRange(2027, 1), { startDate: "2027-02-01", endDate: "2027-02-28" });
  assert.deepEqual(monthRange(2026, 11), { startDate: "2026-12-01", endDate: "2026-12-31" });
  const opts = monthOptions("2026-12-13");
  assert.deepEqual(opts.map((o) => [o.key, o.label, o.started]), [["2026-12", "December", true], ["2027-01", "January", false], ["2027-02", "February", false]]);
});

test("which competition the Board shows", () => {
  const list = [comp("old", "2026-10-01", "2026-10-31"), comp("live-a", "2026-12-01", "2026-12-31"), comp("live-b", "2026-12-05", "2027-01-14"), comp("next", "2027-01-01", "2027-01-31")];
  assert.equal(chooseCompetition(list, "2026-12-13")?.competition.id, "live-b");
  assert.equal(chooseCompetition(list, "2026-12-13", "old")?.competition.id, "old");
  assert.equal(chooseCompetition(list, "2026-12-13", "not-mine")?.competition.id, "live-b");
  assert.equal(chooseCompetition([list[0], list[3]], "2026-12-13")?.competition.id, "next");
  assert.equal(chooseCompetition([list[0]], "2026-12-13")?.competition.id, "old");
  assert.equal(chooseCompetition([], "2026-12-13"), null);
});

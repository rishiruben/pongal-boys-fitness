import { test } from "node:test";
import assert from "node:assert/strict";
import { isTeamColor, nextFreeColor, teamClass, teamStandings } from "../src/lib/teams";

const person = (id: string, teamId: string | null, total: number, today = 0) => ({ id, name: id, teamId, total, today, streak: 0 });

test("team totals sum current members and rank best first", () => {
  const teams = [
    { id: "a", name: "Alpha", color: "cobalt" },
    { id: "b", name: "Bravo", color: "tangerine" },
  ];
  const people = [person("p1", "a", 10.2, 1), person("p2", "a", 5.1, 2), person("p3", "b", 20), person("p4", null, 99)];
  const s = teamStandings(teams, people);
  assert.deepEqual(s.map((t) => [t.id, t.total, t.rank, t.behind]), [["b", 20, 1, 0], ["a", 15.3, 2, 4.7]]);
  assert.equal(s[1].today, 3);
  assert.deepEqual(s[1].members.map((m) => m.id), ["p1", "p2"]);
});

test("people without a team never count for a team", () => {
  const s = teamStandings([{ id: "a", name: "Alpha", color: "cobalt" }], [person("p1", null, 50)]);
  assert.equal(s[0].total, 0);
  assert.equal(s[0].members.length, 0);
});

test("tied teams share a rank", () => {
  const s = teamStandings(
    [
      { id: "a", name: "Alpha", color: "cobalt" },
      { id: "b", name: "Bravo", color: "violet" },
      { id: "c", name: "Charlie", color: "slate" },
    ],
    [person("p1", "a", 10), person("p2", "b", 10), person("p3", "c", 4)],
  );
  assert.deepEqual(s.map((t) => t.rank), [1, 1, 3]);
});

test("colour helpers", () => {
  assert.equal(isTeamColor("cobalt"), true);
  assert.equal(isTeamColor("neon"), false);
  assert.equal(teamClass("neon"), "tc-slate");
  assert.equal(nextFreeColor(["cobalt", "tangerine"]), "raspberry");
});

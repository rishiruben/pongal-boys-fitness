/**
 * Start a competition again with new dates, and keep the days so far as a finished one of its own.
 * The competition keeps its code, invite links, members and double points, so nobody has to join again.
 *
 * Usage: npx tsx scripts/next-round.ts <competition id> <first day> <last day>
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import prisma from "../src/lib/db";
import { freeCode } from "../src/lib/competitions";
import { doubledIn, setDoubled } from "../src/lib/double-points";
import { addDays } from "../src/lib/time";

async function main() {
  const [id, startDate, endDate] = process.argv.slice(2);
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!id || !day.test(startDate ?? "") || !day.test(endDate ?? "") || endDate < startDate) throw new Error("Usage: next-round.ts <competition id> <first day> <last day>");
  const now = await prisma.competition.findUniqueOrThrow({ where: { id }, include: { members: true, teams: true } });
  if (startDate <= now.startDate) throw new Error(`The new round has to start after ${now.startDate}.`);

  const past = randomUUID();
  const lastDay = addDays(startDate, -1);
  const teamIds = new Map(now.teams.map((t) => [t.id, randomUUID()]));
  await prisma.$transaction([
    prisma.competition.create({
      data: {
        id: past,
        name: now.name,
        startDate: now.startDate,
        endDate: now.endDate < lastDay ? now.endDate : lastDay,
        code: await freeCode(),
        teamsOn: now.teamsOn,
        createdById: now.createdById,
        createdAt: now.createdAt,
      },
    }),
    prisma.team.createMany({ data: now.teams.map((t) => ({ id: teamIds.get(t.id)!, competitionId: past, name: t.name, color: t.color, createdAt: t.createdAt })) }),
    prisma.membership.createMany({ data: now.members.map((m) => ({ competitionId: past, userId: m.userId, teamId: m.teamId ? teamIds.get(m.teamId)! : null, joinedAt: m.joinedAt })) }),
    prisma.competition.update({ where: { id }, data: { startDate, endDate } }),
  ]);
  for (const [userId, name] of await doubledIn(id)) await setDoubled(past, userId, name);
  console.log(`${now.name}: ${startDate} to ${endDate}, ${now.members.length} people, same code.`);
  console.log(`Kept as finished: ${now.startDate} to ${now.endDate < lastDay ? now.endDate : lastDay}, id ${past}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);

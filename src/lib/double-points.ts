/**
 * Double points: an organiser can make one person's points count twice in a competition, under a name everyone sees.
 * Each is one setting, "double:<competition>:<person>", so it ends with that competition and never changes older results.
 */
import prisma from "./db";
import { DOUBLE_LABEL } from "./format";

const prefix = (competitionId: string) => `double:${competitionId}:`;

/** Everyone who has it in a competition: user id to the name shown for it. */
export async function doubledIn(competitionId: string): Promise<Map<string, string>> {
  const start = prefix(competitionId);
  const rows = await prisma.setting.findMany({ where: { key: { startsWith: start } } });
  return new Map(rows.map((r) => [r.key.slice(start.length), r.value || DOUBLE_LABEL]));
}

/** Turn it on under a name ("" for the ordinary one), or off with null. */
export async function setDoubled(competitionId: string, userId: string, name: string | null) {
  const key = prefix(competitionId) + userId;
  if (name === null) await prisma.setting.deleteMany({ where: { key } });
  else await prisma.setting.upsert({ where: { key }, create: { key, value: name }, update: { value: name } });
}

/** Forget it for everyone, when a competition is deleted. */
export async function clearDoubled(competitionId: string) {
  await prisma.setting.deleteMany({ where: { key: { startsWith: prefix(competitionId) } } });
}

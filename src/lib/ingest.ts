import prisma from "./db";
import type { NormActivity, NormSteps, ParseResult } from "./ingest-parse";
import { isValidTimeZone } from "./time";

export interface WriteSummary {
  workouts: number;
  stepRecords: number;
  deleted: number;
}

type ActivityRecord = Omit<NormActivity, "source"> & { source: string };

/** Upsert workouts by (user, source, externalId) — re-sending the same workout never double counts. */
export async function upsertActivities(userId: string, activities: ActivityRecord[]): Promise<number> {
  let n = 0;
  for (const a of activities) {
    const data = {
      type: a.type,
      rawType: a.rawType,
      title: a.title,
      startTime: a.startTime,
      durationSec: a.durationSec,
      distanceM: a.distanceM,
      calories: a.calories,
      avgHr: a.avgHr,
      localDate: a.localDate,
    };
    await prisma.activity.upsert({
      where: { userId_source_externalId: { userId, source: a.source, externalId: a.externalId } },
      create: { userId, source: a.source, externalId: a.externalId, ...data },
      update: data,
    });
    n++;
  }
  return n;
}

/** Upsert step records by (user, sourceKey, recordKey). */
export async function upsertSteps(userId: string, steps: NormSteps[]): Promise<number> {
  for (const s of steps) {
    await prisma.stepEntry.upsert({
      where: { userId_sourceKey_recordKey: { userId, sourceKey: s.sourceKey, recordKey: s.recordKey } },
      create: { userId, ...s },
      update: { count: s.count, localDate: s.localDate },
    });
  }
  return steps.length;
}

export async function applyParsed(userId: string, parsed: ParseResult, currentTz: string): Promise<WriteSummary> {
  const workouts = await upsertActivities(userId, parsed.activities);
  const stepRecords = await upsertSteps(userId, parsed.steps);
  let deleted = 0;
  if (parsed.deletedIds.length) {
    const a = await prisma.activity.deleteMany({ where: { userId, source: parsed.source, externalId: { in: parsed.deletedIds } } });
    const s = await prisma.stepEntry.deleteMany({ where: { userId, sourceKey: { startsWith: `${parsed.source}:` }, recordKey: { in: parsed.deletedIds } } });
    deleted = a.count + s.count;
  }
  if (parsed.timezone && parsed.timezone !== currentTz && isValidTimeZone(parsed.timezone)) {
    await prisma.user.update({ where: { id: userId }, data: { timezone: parsed.timezone } });
  }
  return { workouts, stepRecords, deleted };
}

export async function logSync(userId: string, source: string, ok: boolean, summary: string) {
  await prisma.syncEvent.create({ data: { userId, source, ok, summary: summary.slice(0, 300) } });
  // Keep the log small: last 50 events per person.
  const old = await prisma.syncEvent.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, skip: 50, select: { id: true } });
  if (old.length) await prisma.syncEvent.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
}

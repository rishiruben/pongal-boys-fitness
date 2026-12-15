/**
 * Competitions on the server: the one being viewed (kept in a per-device cookie), who may manage
 * one, join-code rate limiting, and turning the original single challenge into the first competition.
 */
import { cookies, headers } from "next/headers";
import prisma from "./db";
import { getSettings } from "./settings";
import { addDays, localDate } from "./time";
import { chooseCompetition, pickCode } from "./competition-core";

export const COMP_COOKIE = "pbf_comp";
/** Id of the competition made from the original challenge settings. */
export const FIRST_ID = "first";
/** Setting written once competitions exist, so deleting every one of them doesn't bring the first back. */
const SET_UP_KEY = "competitionsSetUp";

/** Record that competitions are in use. Call before deleting one. */
export async function markCompetitionsSetUp() {
  await prisma.setting.upsert({ where: { key: SET_UP_KEY }, create: { key: SET_UP_KEY, value: "1" }, update: {} });
}

/**
 * Before competitions existed there was one challenge, configured in Settings, and everyone was in it.
 * The first time this runs it turns that challenge into a competition with all current members.
 */
export async function ensureFirstCompetition() {
  if ((await prisma.competition.count()) > 0) return;
  if (await prisma.setting.findUnique({ where: { key: SET_UP_KEY } })) return;
  const users = await prisma.user.findMany({ select: { id: true } });
  if (!users.length) return;
  const s = await getSettings();
  const code = await freeCode();
  try {
    await prisma.$transaction([
      prisma.competition.create({
        data: {
          id: FIRST_ID,
          name: s.name,
          startDate: s.startDate,
          endDate: s.endDate,
          code,
          teamsOn: true,
          createdById: users.some((u) => u.id === s.adminUserId) ? s.adminUserId : null,
        },
      }),
      prisma.membership.createMany({ data: users.map((u) => ({ competitionId: FIRST_ID, userId: u.id })) }),
    ]);
  } catch {
    // Another request created it at the same moment; that one wins.
  }
}

/** A 4-digit code no unfinished competition is using. */
export async function freeCode(): Promise<string> {
  const yesterday = addDays(localDate(new Date(), "UTC"), -1);
  const open = await prisma.competition.findMany({ where: { endDate: { gte: yesterday } }, select: { code: true } });
  return pickCode(new Set(open.map((c) => c.code)));
}

/** Every competition someone is in, with their team in each. */
export function myMemberships(userId: string) {
  return prisma.membership.findMany({
    where: { userId },
    include: { competition: true, team: true },
    orderBy: { joinedAt: "desc" },
  });
}

export type MembershipWithCompetition = Awaited<ReturnType<typeof myMemberships>>[number];

/** Every competition someone is in, and the one this device is looking at (see chooseCompetition). */
export async function myCompetitions(user: { id: string; timezone: string }) {
  await ensureFirstCompetition();
  const list = await myMemberships(user.id);
  const preferred = (await cookies()).get(COMP_COOKIE)?.value ?? null;
  const today = localDate(new Date(), user.timezone);
  return { list, today, current: chooseCompetition(list, today, preferred) };
}

/** The competition this device is looking at, or null if they're in none. */
export async function currentMembership(user: { id: string; timezone: string }): Promise<MembershipWithCompetition | null> {
  return (await myCompetitions(user)).current;
}

/** How many people are in each of these competitions. */
export async function memberCounts(ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const rows = await prisma.membership.groupBy({ by: ["competitionId"], where: { competitionId: { in: ids } }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.competitionId, r._count._all]));
}

/** Remember which competition this device shows. Only call from server actions or route handlers. */
export async function rememberCompetition(id: string) {
  const proto = ((await headers()).get("x-forwarded-proto") ?? "").split(",")[0].trim();
  (await cookies()).set(COMP_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: proto === "https", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

/** The person who started a competition can manage it; so can the app's organiser. */
export async function canManage(competition: { createdById: string | null }, userId: string): Promise<boolean> {
  if (competition.createdById === userId) return true;
  const s = await getSettings();
  return s.adminUserId === userId;
}

/* ---------- join-code rate limit ----------
 * 4-digit codes are easy to guess, so wrong codes are limited per person: 8 an hour.
 * Kept in memory (one server process); a restart clears it, which is fine for this purpose.
 */

const WINDOW_MS = 60 * 60 * 1000;
const MAX_WRONG = 8;
const store = globalThis as unknown as { __pbfCodeMisses?: Map<string, number[]> };
const misses = (store.__pbfCodeMisses ??= new Map<string, number[]>());

function recent(userId: string): number[] {
  const now = Date.now();
  const list = (misses.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  misses.set(userId, list);
  return list;
}

export function codeTriesLeft(userId: string): boolean {
  return recent(userId).length < MAX_WRONG;
}

export function recordWrongCode(userId: string) {
  recent(userId).push(Date.now());
}

/** The original group competition (made from the old challenge settings), if it hasn't finished. */
export async function openFirstCompetition() {
  await ensureFirstCompetition();
  const yesterday = addDays(localDate(new Date(), "UTC"), -1);
  return prisma.competition.findFirst({ where: { id: FIRST_ID, endDate: { gte: yesterday } } });
}

/** An unfinished competition with this code, if any. */
export function findOpenByCode(code: string) {
  const yesterday = addDays(localDate(new Date(), "UTC"), -1);
  return prisma.competition.findFirst({ where: { code, endDate: { gte: yesterday } }, orderBy: { createdAt: "desc" } });
}

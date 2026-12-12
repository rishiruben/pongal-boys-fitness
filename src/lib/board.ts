/**
 * Read model for the app: loads raw data once, scores it, and builds the leaderboard,
 * per-person stats and the activity feed.
 */
import prisma from "./db";
import { getKind } from "./activities";
import { dailySteps, dailyTotals, scoreActivities, streak, sumPoints, type DayTotal } from "./scoring";
import { getSettings, type ChallengeSettings } from "./settings";
import { addDays, daysBetween, localDate, weekStart } from "./time";

export interface PersonRow {
  id: string;
  name: string;
  emoji: string;
  week: number;
  total: number;
  today: number;
  todaySteps: number;
  streak: number;
  /** Points per day for the current week, Monday first (7 numbers). */
  weekDays: number[];
  lastSyncAt: Date | null;
  sources: string[];
  rankWeek: number;
  rankTotal: number;
}

export interface FeedItem {
  id: string;
  userId: string;
  userName: string;
  emoji: string;
  kindEmoji: string;
  kindLabel: string;
  title: string | null;
  source: string;
  startTime: Date;
  localDate: string;
  durationSec: number;
  distanceM: number | null;
  points: number;
  capped: boolean;
  cheers: { fromUserId: string; name: string; emoji: string }[];
}

export interface Board {
  settings: ChallengeSettings;
  today: string;
  weekStart: string;
  weekEnd: string;
  /** 1-based day number within the challenge (0 = not started yet). */
  dayNumber: number;
  totalDays: number;
  phase: "upcoming" | "live" | "finished";
  people: PersonRow[];
  feed: FeedItem[];
  days: Map<string, Map<string, DayTotal>>;
}

function rankBy(rows: PersonRow[], key: "week" | "total", assign: "rankWeek" | "rankTotal") {
  const sorted = [...rows].sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name));
  let rank = 0;
  let prev = Number.NaN;
  sorted.forEach((r, i) => {
    if (r[key] !== prev) rank = i + 1;
    prev = r[key];
    r[assign] = rank;
  });
}

export async function loadBoard(opts: { feedLimit?: number; viewerTz?: string } = {}): Promise<Board> {
  const settings = await getSettings();
  const today = localDate(new Date(), opts.viewerTz || settings.timezone);
  const from = addDays(settings.startDate < today ? settings.startDate : today, -7);

  const [users, activities, stepRows, lastSyncs] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.activity.findMany({
      where: { localDate: { gte: from } },
      include: { cheers: { include: { fromUser: { select: { id: true, name: true, emoji: true } } } } },
      orderBy: { startTime: "desc" },
    }),
    prisma.stepEntry.findMany({ where: { localDate: { gte: from } } }),
    prisma.syncEvent.groupBy({ by: ["userId", "source"], where: { ok: true }, _max: { createdAt: true } }),
  ]);

  const scored = scoreActivities(activities);
  const steps = dailySteps(stepRows);
  const days = dailyTotals(scored, steps);

  const wkStart = weekStart(today);
  const wkEnd = addDays(wkStart, 6);
  const challengeFrom = settings.startDate;
  const challengeTo = settings.endDate;

  const people: PersonRow[] = users.map((u) => {
    const d = days.get(u.id);
    const syncs = lastSyncs.filter((s) => s.userId === u.id);
    const last = syncs.reduce<Date | null>((m, s) => (s._max.createdAt && (!m || s._max.createdAt > m) ? s._max.createdAt : m), null);
    const sources = new Set(syncs.map((s) => s.source));
    if (u.stravaRefreshToken) sources.add("strava");
    // Week view is clipped to the challenge window so pre-challenge workouts don't count.
    const wkFrom = wkStart < challengeFrom ? challengeFrom : wkStart;
    return {
      id: u.id,
      name: u.name,
      emoji: u.emoji,
      week: sumPoints(d, wkFrom, wkEnd < challengeTo ? wkEnd : challengeTo),
      total: sumPoints(d, challengeFrom, challengeTo),
      today: d?.get(today)?.total ?? 0,
      todaySteps: d?.get(today)?.steps ?? 0,
      streak: streak(d, today, addDays),
      weekDays: Array.from({ length: 7 }, (_, i) => {
        const date = addDays(wkStart, i);
        return date >= challengeFrom && date <= challengeTo ? d?.get(date)?.total ?? 0 : 0;
      }),
      lastSyncAt: last,
      sources: [...sources],
      rankWeek: 0,
      rankTotal: 0,
    };
  });
  rankBy(people, "week", "rankWeek");
  rankBy(people, "total", "rankTotal");

  const names = new Map(users.map((u) => [u.id, u]));
  const feed: FeedItem[] = scored
    .filter((s) => !s.duplicateOf && s.points > 0)
    .slice(0, opts.feedLimit ?? 40)
    .map((s) => {
      const a = s.activity;
      const u = names.get(a.userId)!;
      const kind = getKind(a.type);
      return {
        id: a.id,
        userId: a.userId,
        userName: u?.name ?? "?",
        emoji: u?.emoji ?? "💪",
        kindEmoji: kind.emoji,
        kindLabel: kind.label,
        title: a.title,
        source: a.source,
        startTime: a.startTime,
        localDate: a.localDate,
        durationSec: a.durationSec,
        distanceM: a.distanceM,
        points: s.points,
        capped: s.capped,
        cheers: a.cheers.map((c) => ({ fromUserId: c.fromUser.id, name: c.fromUser.name, emoji: c.fromUser.emoji })),
      };
    });

  const totalDays = daysBetween(challengeFrom, challengeTo) + 1;
  const phase = today < challengeFrom ? "upcoming" : today > challengeTo ? "finished" : "live";
  const dayNumber = phase === "upcoming" ? 0 : Math.min(totalDays, daysBetween(challengeFrom, today) + 1);

  return { settings, today, weekStart: wkStart, weekEnd: wkEnd, dayNumber, totalDays, phase, people, feed, days };
}

/** One person's sessions (including duplicates, so they can see why something scored 0). */
export async function personActivities(userId: string, limit = 30) {
  const rows = await prisma.activity.findMany({ where: { userId }, orderBy: { startTime: "desc" }, take: 200 });
  return scoreActivities(rows).slice(0, limit);
}

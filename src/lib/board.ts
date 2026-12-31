/**
 * Read model for the app: loads raw data once, scores it, and builds the leaderboard,
 * per-person stats and the activity feed.
 */
import prisma from "./db";
import { getKind, GOAL, rulesFor, type Rules } from "./activities";
import { doubledIn } from "./double-points";
import { shortNames } from "./format";
import { dailySteps, dailyTotals, isCounted, scoreActivities, streak, sumPoints, type DayTotal } from "./scoring";
import { getSettings, type ChallengeSettings } from "./settings";
import { teamStandings, type TeamStanding } from "./teams";
import { addDays, daysBetween, localDate, weekStart } from "./time";

export interface PersonRow {
  id: string;
  name: string;
  /** First name, or a bit more when someone shares it. */
  short: string;
  emoji: string;
  /** Order of joining, which picks their avatar colour. */
  index: number;
  teamId: string | null;
  week: number;
  total: number;
  today: number;
  todaySteps: number;
  streak: number;
  /** Points per day for the current week, Monday first (7 numbers). */
  weekDays: number[];
  lastSyncAt: Date | null;
  sources: string[];
  /** Whether anything has ever arrived for them, so "no data yet" never reads as a zero. */
  synced: boolean;
  /** Set when their points count double here: the name shown for it. */
  double: string | null;
  rankWeek: number;
  rankTotal: number;
}

export interface FeedItem {
  id: string;
  userId: string;
  userName: string;
  emoji: string;
  kindKey: string;
  kindLabel: string;
  title: string | null;
  source: string;
  startTime: Date;
  localDate: string;
  durationSec: number;
  distanceM: number | null;
  points: number;
  capped: boolean;
  /** A walk or hike that counts through the day's steps. */
  inSteps: boolean;
  cheers: { fromUserId: string; name: string; emoji: string }[];
}

/** The competition a board is for. */
export interface CompetitionRef {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  code: string;
  teamsOn: boolean;
  createdById: string | null;
}

export interface Board {
  /** App-wide settings (timezone, invite link, organiser). */
  settings: ChallengeSettings;
  competition: CompetitionRef;
  rules: Rules;
  /** Points that make a day count. */
  goal: number;
  today: string;
  weekStart: string;
  weekEnd: string;
  /** 1-based day number within the challenge (0 = not started yet). */
  dayNumber: number;
  totalDays: number;
  phase: "upcoming" | "live" | "finished";
  people: PersonRow[];
  /** Team standings, best first (empty when the organiser hasn't made teams). */
  teams: TeamStanding<PersonRow>[];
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

/** Leaderboard, stats and feed for one competition: its members, scored within its dates. */
export async function loadBoard(opts: { competition: CompetitionRef; feedLimit?: number; viewerTz?: string }): Promise<Board> {
  const settings = await getSettings();
  const comp = opts.competition;
  const rules = rulesFor(comp.startDate);
  const goal = GOAL[rules];
  const today = localDate(new Date(), opts.viewerTz || settings.timezone);
  const from = addDays(comp.startDate < today ? comp.startDate : today, -7);

  const memberships = await prisma.membership.findMany({ where: { competitionId: comp.id }, include: { user: true }, orderBy: { joinedAt: "asc" } });
  const users = memberships.map((m) => m.user);
  const teamOf = new Map(memberships.map((m) => [m.userId, m.teamId]));
  const ids = users.map((u) => u.id);

  const [activities, stepRows, lastSyncs, teamRows, doubled] = await Promise.all([
    prisma.activity.findMany({
      where: { localDate: { gte: from }, userId: { in: ids } },
      include: { cheers: { include: { fromUser: { select: { id: true, name: true, emoji: true } } } } },
      orderBy: { startTime: "desc" },
    }),
    prisma.stepEntry.findMany({ where: { localDate: { gte: from }, userId: { in: ids } } }),
    prisma.syncEvent.groupBy({ by: ["userId", "source"], where: { ok: true, userId: { in: ids } }, _max: { createdAt: true } }),
    prisma.team.findMany({ where: { competitionId: comp.id }, orderBy: { createdAt: "asc" } }),
    doubledIn(comp.id),
  ]);

  const steps = dailySteps(stepRows);
  const scored = scoreActivities(activities, doubled, rules, steps);
  const days = dailyTotals(scored, steps, doubled, rules);

  const wkStart = weekStart(today);
  const wkEnd = addDays(wkStart, 6);
  const challengeFrom = comp.startDate;
  const challengeTo = comp.endDate;

  const short = shortNames(users.map((u) => u.name));
  const people: PersonRow[] = users.map((u, index) => {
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
      short: short[index],
      emoji: u.emoji,
      index,
      teamId: teamOf.get(u.id) ?? null,
      week: sumPoints(d, wkFrom, wkEnd < challengeTo ? wkEnd : challengeTo),
      total: sumPoints(d, challengeFrom, challengeTo),
      today: d?.get(today)?.total ?? 0,
      todaySteps: d?.get(today)?.steps ?? 0,
      streak: streak(d, today < challengeTo ? today : challengeTo, addDays, challengeFrom, goal),
      weekDays: Array.from({ length: 7 }, (_, i) => {
        const date = addDays(wkStart, i);
        return date >= challengeFrom && date <= challengeTo ? d?.get(date)?.total ?? 0 : 0;
      }),
      lastSyncAt: last,
      sources: [...sources],
      synced: last !== null || sources.size > 0,
      double: doubled.get(u.id) ?? null,
      rankWeek: 0,
      rankTotal: 0,
    };
  });
  rankBy(people, "week", "rankWeek");
  rankBy(people, "total", "rankTotal");

  const names = new Map(users.map((u) => [u.id, u]));
  // Only workouts that count here: one from before the start would show points nobody got.
  const feed: FeedItem[] = scored
    .filter((s) => isCounted(s) && s.activity.localDate >= challengeFrom && s.activity.localDate <= challengeTo)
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
        kindKey: kind.key,
        kindLabel: kind.label,
        title: a.title,
        source: a.source,
        startTime: a.startTime,
        localDate: a.localDate,
        durationSec: a.durationSec,
        distanceM: a.distanceM,
        points: s.points,
        capped: s.capped,
        inSteps: Boolean(s.inSteps),
        cheers: a.cheers.map((c) => ({ fromUserId: c.fromUser.id, name: c.fromUser.name, emoji: c.fromUser.emoji })),
      };
    });

  const totalDays = daysBetween(challengeFrom, challengeTo) + 1;
  const phase = today < challengeFrom ? "upcoming" : today > challengeTo ? "finished" : "live";
  const dayNumber = phase === "upcoming" ? 0 : Math.min(totalDays, daysBetween(challengeFrom, today) + 1);

  const teams = teamStandings(teamRows, people);

  return { settings, competition: comp, rules, goal, today, weekStart: wkStart, weekEnd: wkEnd, dayNumber, totalDays, phase, people, teams, feed, days };
}

/** One person's sessions as a competition scores them (including duplicates, so they can see why something scored 0). */
export async function personActivities(userId: string, limit = 30, competition?: { id: string; startDate: string }) {
  const [rows, stepRows, doubled] = await Promise.all([
    prisma.activity.findMany({ where: { userId }, orderBy: { startTime: "desc" }, take: Math.max(200, limit) }),
    prisma.stepEntry.findMany({ where: { userId } }),
    competition ? doubledIn(competition.id) : undefined,
  ]);
  const rules = rulesFor(competition?.startDate ?? localDate(new Date(), "UTC"));
  return scoreActivities(rows, doubled, rules, dailySteps(stepRows)).slice(0, limit);
}

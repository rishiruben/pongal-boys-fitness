/**
 * Deterministic scoring. Pure functions over plain data (no database), so they are easy to
 * unit-test and to re-run after the rules change. Each takes the competition's rules.
 */
import { DAY_LIMIT, getKind, GOAL, isOnFoot, minutesPerPoint, STEP_BAR, STEPS_DAILY_CAP, STEPS_PER_POINT, STEPS_PER_POINT_ABOVE, type Rules } from "./activities";

/** Sessions shorter than this earn nothing (accidental taps on a watch). */
export const MIN_SESSION_SEC = 120;
/** Two sessions are the same workout if they overlap this much (any source: Apple Health and Health Connect merge several apps). */
const OVERLAP_SAME_WORKOUT = 0.5;
/** When the same workout arrives from several sources, keep the most detailed one. */
const SOURCE_PRIORITY: Record<string, number> = { strava: 3, apple: 2, android: 2, manual: 1 };

export interface ActivityInput {
  id: string;
  userId: string;
  source: string;
  type: string;
  startTime: Date;
  durationSec: number;
  distanceM: number | null;
  localDate: string;
}

export interface ScoredActivity<T extends ActivityInput = ActivityInput> {
  activity: T;
  points: number;
  /** Points before the cap. */
  rawPoints: number;
  /** Cut by the cap on a session (GoJoe's rules) or by the limit for a day (simple rules). */
  capped: boolean;
  /** A walk or hike that counts through the day's steps, because those earn more (simple rules). */
  inSteps?: boolean;
  /** Set when this session is a duplicate of another source's copy of the same workout. */
  duplicateOf: string | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The people who have double points in the competition being scored. GoJoe's rules double after the caps, the simple rules before the bar and the limit. */
export interface Doubled {
  has(userId: string): boolean;
}
const NOBODY: Doubled = new Set<string>();

export function activityPoints(a: Pick<ActivityInput, "type" | "durationSec" | "distanceM">, rules: Rules = "gojoe"): { points: number; rawPoints: number; capped: boolean } {
  if (rules === "simple") {
    const points = a.durationSec >= MIN_SESSION_SEC ? round1(a.durationSec / 60 / minutesPerPoint(a.type)) : 0;
    return { points, rawPoints: points, capped: false };
  }
  if (!a.durationSec || a.durationSec < MIN_SESSION_SEC) {
    // A distance-only manual entry (no duration) still counts for distance sports.
    if (!(a.distanceM && a.distanceM > 0)) return { points: 0, rawPoints: 0, capped: false };
  }
  const kind = getKind(a.type);
  const minutes = (a.durationSec || 0) / 60;
  let raw = 0;
  if (kind.mode === "distance") {
    if (a.distanceM && a.distanceM > 0) raw = a.distanceM / 1000 / kind.perPoint;
    else if (kind.fallbackMinPerPoint) raw = minutes / kind.fallbackMinPerPoint;
  } else {
    raw = minutes / kind.perPoint;
  }
  const capped = raw > kind.cap;
  return { points: round1(Math.min(raw, kind.cap)), rawPoints: round1(raw), capped };
}

/** Points for a day's steps. `times` is 2 for someone with double points. */
export function stepPoints(steps: number, rules: Rules = "gojoe", times = 1): number {
  if (!steps || steps <= 0) return 0;
  if (rules === "simple") return round1(Math.min(Math.max(0, steps * times - STEP_BAR) / STEPS_PER_POINT_ABOVE, DAY_LIMIT));
  return round1(round1(Math.min(steps / STEPS_PER_POINT, STEPS_DAILY_CAP)) * times);
}

/** Steps still needed for a day to reach the daily goal if nothing else is added; 0 once it has. `points` are those that steps add to. */
export function stepsToGoal(steps: number, points: number, double = false, rules: Rules = "gojoe"): number {
  const times = double ? 2 : 1;
  const need = GOAL[rules] - points;
  if (need <= 0) return 0;
  // Step points are rounded to 0.1, so the goal is met from half a tenth below it.
  const total = rules === "simple" ? (STEP_BAR + (need - 0.05) * STEPS_PER_POINT_ABOVE) / times : (need / times - 0.05) * STEPS_PER_POINT;
  return Math.max(0, Math.ceil(total - 1e-6) - steps);
}

/**
 * Score a user's sessions and mark duplicates: one workout that reaches us twice, either via
 * two routes (Strava and Apple Health) or because two apps on the phone both wrote it to Apple
 * Health / Health Connect (a gym app's "Strength" plus the watch's generic "Workout"). Within an
 * overlapping pair the higher-priority source wins, then a named activity beats a generic
 * "other", then the higher-scoring copy. Hand-added sessions carry no real clock time, so they
 * are never matched by overlap.
 */
export function scoreActivities<T extends ActivityInput>(activities: T[], doubled: Doubled = NOBODY, rules: Rules = "gojoe", steps: Steps = new Map()): ScoredActivity<T>[] {
  const scored: ScoredActivity<T>[] = activities.map((activity) => ({ activity, ...activityPoints(activity, rules), duplicateOf: null }));
  const byUser = new Map<string, ScoredActivity<T>[]>();
  for (const s of scored) {
    const list = byUser.get(s.activity.userId) ?? [];
    list.push(s);
    byUser.set(s.activity.userId, list);
  }
  const rank = (s: ScoredActivity<T>) => (SOURCE_PRIORITY[s.activity.source] ?? 0) * 1000 + (s.activity.type === "other" ? 0 : 100) + s.points;
  for (const list of byUser.values()) {
    list.sort((a, b) => a.activity.startTime.getTime() - b.activity.startTime.getTime());
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.duplicateOf || a.activity.source === "manual") continue;
      const aStart = a.activity.startTime.getTime();
      const aEnd = aStart + a.activity.durationSec * 1000;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const bStart = b.activity.startTime.getTime();
        if (bStart >= aEnd) break;
        if (b.duplicateOf || b.activity.source === "manual") continue;
        const bEnd = bStart + b.activity.durationSec * 1000;
        const overlap = Math.min(aEnd, bEnd) - Math.max(aStart, bStart);
        const shorter = Math.max(1, Math.min(aEnd - aStart, bEnd - bStart));
        if (overlap / shorter < OVERLAP_SAME_WORKOUT) continue;
        const [keep, drop] = rank(a) >= rank(b) ? [a, b] : [b, a];
        drop.duplicateOf = keep.activity.id;
        if (drop === a) break;
      }
    }
  }
  for (const s of scored) {
    if (s.duplicateOf) s.points = 0;
    else if (doubled.has(s.activity.userId)) s.points = round1(s.points * 2);
  }
  if (rules === "simple") settleDays(scored, doubled, steps);
  return scored;
}

/**
 * The simple rules look at whole days. Walks and hikes are also in the day's steps, so whichever
 * earns more counts and the other doesn't. Then a day over the limit loses the rest from its workouts, walks last.
 */
function settleDays(scored: ScoredActivity[], doubled: Doubled, steps: Steps) {
  const sum = (list: ScoredActivity[]) => round1(list.reduce((n, s) => n + s.points, 0));
  const days = new Map<string, ScoredActivity[]>();
  for (const s of scored) {
    if (s.duplicateOf || s.points <= 0) continue;
    const key = `${s.activity.userId}\u0000${s.activity.localDate}`;
    days.set(key, [...(days.get(key) ?? []), s]);
  }
  for (const list of days.values()) {
    const { userId, localDate } = list[0].activity;
    let walked = stepPoints(steps.get(userId)?.get(localDate) ?? 0, "simple", doubled.has(userId) ? 2 : 1);
    const onFoot = list.filter((s) => isOnFoot(s.activity.type));
    if (sum(onFoot) > walked) walked = 0;
    else
      for (const s of onFoot) {
        s.points = 0;
        s.inSteps = true;
      }
    let over = round1(walked + sum(list) - DAY_LIMIT);
    for (const s of [...list].sort((a, b) => Number(isOnFoot(a.activity.type)) - Number(isOnFoot(b.activity.type)) || b.points - a.points)) {
      if (over <= 0 || s.points <= 0) break;
      const cut = Math.min(over, s.points);
      s.points = round1(s.points - cut);
      s.capped = true;
      over = round1(over - cut);
    }
  }
}

/** Whether a workout belongs in lists and counts: not a second copy, and not too short. One that counts through the day's steps does belong. */
export const isCounted = (s: ScoredActivity) => !s.duplicateOf && (s.points > 0 || s.capped || Boolean(s.inSteps));

/** Each workout once, with the source of every other copy that arrived. */
export function foldDuplicates<T extends ActivityInput>(scored: ScoredActivity<T>[]): (ScoredActivity<T> & { copies: string[] })[] {
  const byId = new Map(scored.map((s) => [s.activity.id, { ...s, copies: [] as string[] }]));
  for (const s of scored) {
    let kept = s;
    while (kept.duplicateOf && byId.has(kept.duplicateOf)) kept = byId.get(kept.duplicateOf)!;
    if (kept !== s) byId.get(kept.activity.id)!.copies.push(s.activity.source);
  }
  return [...byId.values()].filter((s) => !s.duplicateOf);
}

/** Steps by person and day. */
export type Steps = Map<string, Map<string, number>>;

export interface StepInput {
  userId: string;
  localDate: string;
  sourceKey: string;
  count: number;
}

/**
 * Daily step totals per user. Each source's records are summed; the day's total is the
 * largest single-source sum, so a phone and a watch reporting the same walk don't add up.
 * HC Webhook's records ("android:combined") are day totals already. After a flight it sends the same date again
 * on the new clock, and sometimes only the end of a day, so of those the largest counts.
 */
export function dailySteps(entries: StepInput[]): Steps {
  const perSource = new Map<string, number>();
  for (const e of entries) {
    const k = `${e.userId}\u0000${e.localDate}\u0000${e.sourceKey}`;
    const before = perSource.get(k) ?? 0;
    const count = Math.max(0, e.count);
    perSource.set(k, e.sourceKey === "android:combined" ? Math.max(before, count) : before + count);
  }
  const out = new Map<string, Map<string, number>>();
  for (const [k, total] of perSource) {
    const [userId, date] = k.split("\u0000");
    const days = out.get(userId) ?? new Map<string, number>();
    days.set(date, Math.max(days.get(date) ?? 0, total));
    out.set(userId, days);
  }
  return out;
}

export interface DayTotal {
  date: string;
  activityPoints: number;
  /** The part of activityPoints from walks and hikes that earned more than the day's steps, which then earn nothing (simple rules). */
  footPoints?: number;
  steps: number;
  stepPoints: number;
  total: number;
}

/** Per-user, per-day totals from scored sessions and daily steps. Use the rules the sessions were scored with. */
export function dailyTotals(scored: ScoredActivity[], steps: Steps, doubled: Doubled = NOBODY, rules: Rules = "gojoe"): Map<string, Map<string, DayTotal>> {
  const out = new Map<string, Map<string, DayTotal>>();
  const get = (userId: string, date: string) => {
    const days = out.get(userId) ?? new Map<string, DayTotal>();
    out.set(userId, days);
    let d = days.get(date);
    if (!d) {
      d = { date, activityPoints: 0, steps: 0, stepPoints: 0, total: 0 };
      days.set(date, d);
    }
    return d;
  };
  for (const s of scored) {
    if (s.points <= 0) continue;
    const d = get(s.activity.userId, s.activity.localDate);
    d.activityPoints = round1(d.activityPoints + s.points);
    if (rules === "simple" && isOnFoot(s.activity.type)) d.footPoints = round1((d.footPoints ?? 0) + s.points);
  }
  for (const [userId, days] of steps) {
    for (const [date, count] of days) {
      const d = get(userId, date);
      d.steps = count;
      d.stepPoints = d.footPoints ? 0 : stepPoints(count, rules, doubled.has(userId) ? 2 : 1);
    }
  }
  const most = rules === "simple" ? DAY_LIMIT : Infinity;
  for (const days of out.values()) for (const d of days.values()) d.total = Math.min(most, round1(d.activityPoints + d.stepPoints));
  return out;
}

export function sumPoints(days: Map<string, DayTotal> | undefined, from: string, to: string): number {
  if (!days) return 0;
  let t = 0;
  for (const d of days.values()) if (d.date >= from && d.date <= to) t += d.total;
  return round1(t);
}

/** Consecutive days that reached the goal, ending today (or yesterday, so the streak survives until tonight), none of them before `since`. */
export function streak(days: Map<string, DayTotal> | undefined, today: string, addDays: (d: string, n: number) => string, since = "", goal = GOAL.gojoe): number {
  if (!days) return 0;
  const active = (date: string) => date >= since && (days.get(date)?.total ?? 0) >= goal;
  let cursor = active(today) ? today : addDays(today, -1);
  let n = 0;
  while (active(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

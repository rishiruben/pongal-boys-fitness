/**
 * Day-by-day standings for the track, the season chart, the show-up grid and the player charts. Pure
 * functions over the Board's daily totals, so the last frame of a replay always equals the Board.
 */
import { addDays, daysBetween } from "./time";

const round1 = (n: number) => Math.round(n * 10) / 10;

/** How full each of `count` marks is when `value` fills them in order: 2.5 over 4 is 1, 1, 0.5, 0. */
export const fillParts = (value: number, count: number) => Array.from({ length: count }, (_, i) => Math.max(0, Math.min(1, value - i)));

/** Every date from `from` to `to`, both included. */
export function dateRange(from: string, to: string): string[] {
  return Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i));
}

/**
 * The dates a phone-width chart has room for: the whole competition when it fits, otherwise the
 * latest `max` days with up to a week of upcoming days on the end.
 */
export function chartDates(start: string, end: string, today: string, max = 42): string[] {
  const all = dateRange(start, end);
  if (all.length <= max) return all;
  const now = Math.min(all.length - 1, Math.max(0, daysBetween(start, today)));
  const stop = Math.min(all.length, Math.max(max, now + 8));
  return all.slice(stop - max, stop);
}

/**
 * Points for each date. A friend in a later timezone can already have points for the viewer's
 * tomorrow; those join the last date so the race ends on the Board's total.
 */
export function dailyPoints(days: Map<string, { total: number }> | undefined, dates: string[], endDate: string): number[] {
  const out = dates.map((d) => days?.get(d)?.total ?? 0);
  const last = dates.length - 1;
  if (days && last >= 0) {
    for (const [date, d] of days) if (date > dates[last] && date <= endDate) out[last] = round1(out[last] + d.total);
  }
  return out;
}

/** Several people's days added into one team's days. */
export function sumDays(rows: number[][], length: number): number[] {
  return Array.from({ length }, (_, i) => round1(rows.reduce((s, r) => s + (r[i] ?? 0), 0)));
}

/** Running totals with a leading 0, so index k is the total after k days. */
export function runningTotals(daily: number[]): number[] {
  const out = [0];
  for (const d of daily) out.push(round1(out[out.length - 1] + d));
  return out;
}

export interface Standing {
  /** Position in the list that was passed in. */
  index: number;
  /** 1-based; tied totals share a rank. */
  rank: number;
  total: number;
}

/** Ranks a list of totals, best first. Level totals share a rank and keep the order they came in. */
function rankTotals(totals: number[]): Standing[] {
  const rows = totals.map((total, index) => ({ index, total })).sort((a, b) => b.total - a.total);
  let rank = 0;
  let prev = Number.NaN;
  return rows.map((r, i) => {
    if (r.total !== prev) rank = i + 1;
    prev = r.total;
    return { index: r.index, rank, total: r.total };
  });
}

/** Standings after `day` days, best first. Level lanes keep the order they came in, so a lane only moves when a score moves it. */
export function standingsAt(lanes: { totals: number[] }[], day: number): Standing[] {
  return rankTotals(lanes.map((l) => l.totals[Math.min(day, l.totals.length - 1)] ?? 0));
}

/** One moment of the race. Every list follows the lanes given to `momentAt`. */
export interface Moment {
  /** Days into the race: 2.5 is halfway through day 3. */
  t: number;
  /** The day that falls on, counting from 0. */
  day: number;
  totals: number[];
  /** Earned so far on that day. */
  today: number[];
  /** Lanes, best first. */
  order: number[];
  /** 1-based; tied totals share a place. */
  places: number[];
}

/** The race `t` days in, from each lane's running totals. `now` replaces the latest totals while new points are still being run in. */
export function momentAt(lanes: number[][], t: number, now?: number[]): Moment {
  const days = Math.max(0, ...lanes.map((l) => l.length - 1));
  const totals = now && t >= days ? now : lanes.map((l) => totalAt(l, t));
  const day = Math.max(0, Math.min(days, Math.ceil(t)) - 1);
  const ranked = rankTotals(totals);
  const places: number[] = [];
  for (const r of ranked) places[r.index] = r.rank;
  return { t, day, totals, today: totals.map((v, i) => Math.max(0, v - lanes[i][day])), order: ranked.map((r) => r.index), places };
}

/** Who someone is measured against: the next person up, or the runner-up when they lead. */
export function rival<T extends { id: string; name: string; rankTotal: number }>(people: T[], id: string): T | undefined {
  const ranked = [...people].sort((a, b) => a.rankTotal - b.rankTotal || a.name.localeCompare(b.name));
  return ranked[ranked.findIndex((p) => p.id === id) - 1] ?? ranked[1];
}

/** Points `t` days in, so 2.5 is halfway through day 3. Takes running totals. */
export function totalAt(totals: number[], t: number): number {
  const last = totals.length - 1;
  const k = Math.min(last, Math.max(0, Math.floor(t)));
  return k === last ? totals[last] : totals[k] + (totals[k + 1] - totals[k]) * (t - k);
}

/** A round distance between lines (5, 10, 20, 50, 100...), so `span` points need at most `most` of them. */
export function niceStep(span: number, most: number): number {
  if (!Number.isFinite(span) || span <= 0) return 5;
  for (let p = 1; ; p *= 10) for (const m of [5, 10, 20]) if (span / (m * p) <= most) return m * p;
}

/** Who gets a lane when the track is full: the leader and the people closest to you. Takes them best first. */
export function trackLanes<T>(ranked: T[], me: number, most: number): T[] {
  if (ranked.length <= most) return ranked;
  const near = most - 1;
  const from = Math.min(ranked.length - near, Math.max(1, me - Math.floor(near / 2)));
  return [ranked[0], ...ranked.slice(from, from + near)];
}

export interface ReplayClock {
  /** How long the whole replay takes. */
  ms: number;
  /** Days into the race once `u` (0 to 1) of the replay has played. */
  at: (u: number) => number;
}

/** Timing for the track's replay: a steady run that slows down around the last few moments you pass someone. */
export function replayClock(mine: number[], others: number[][], dayMs: number): ReplayClock {
  const days = mine.length - 1;
  const step = 0.04;
  const passes: number[] = [];
  for (const o of others) {
    for (let t = 0.6; t < days - 0.05; t += step) {
      if (totalAt(mine, t) < totalAt(o, t) && totalAt(mine, t + step) >= totalAt(o, t + step)) passes.push(t + step / 2);
    }
  }
  const slow = passes.sort((a, b) => a - b).slice(-5);
  // A slow moment lasts as long on screen in a 33-day race as in a 10-day one.
  const width = 130 / dayMs;
  const pace = (t: number) => {
    const ends = Math.min(1, 0.35 + t * 1.5, 0.35 + (days - t) * 1.5);
    return Math.max(0.2, slow.reduce((v, s) => v * (1 - 0.74 * Math.exp(-(((t - s) / width) ** 2))), ends));
  };
  const parts = 600;
  const clock = [0];
  for (let k = 1; k <= parts; k++) clock.push(clock[k - 1] + 1 / pace(((k - 0.5) / parts) * days));
  const all = clock[parts];
  return {
    ms: (all / parts) * days * dayMs,
    at: (u) => {
      const w = Math.min(1, Math.max(0, u)) * all;
      let lo = 0;
      let hi = parts;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (clock[mid] <= w) lo = mid;
        else hi = mid;
      }
      return ((lo + (w - clock[lo]) / (clock[hi] - clock[lo])) / parts) * days;
    },
  };
}

/**
 * Moves labels that would touch just far enough apart, inside `lo` to `hi`. Labels that want the
 * same spot keep the order they came in. Returns the new positions in that order.
 */
export function spread(want: number[], gap: number, lo: number, hi: number): number[] {
  // Labels that touch form a block, centred on where its labels wanted to be.
  const blocks: { items: number[]; sum: number; start: number }[] = [];
  const sorted = want.map((_, i) => i).sort((a, b) => want[a] - want[b] || a - b);
  for (const i of sorted) {
    let b = { items: [i], sum: want[i], start: want[i] };
    for (let q = blocks.at(-1); q && q.start + q.items.length * gap > b.start; q = blocks.at(-1)) {
      blocks.pop();
      const items = [...q.items, ...b.items];
      const sum = q.sum + b.sum - b.items.length * q.items.length * gap;
      b = { items, sum, start: sum / items.length };
    }
    blocks.push(b);
  }
  let floor = lo;
  for (const b of blocks) {
    b.start = Math.max(b.start, floor);
    floor = b.start + b.items.length * gap;
  }
  let ceiling = hi + gap;
  for (const b of [...blocks].reverse()) {
    b.start = Math.min(b.start, ceiling - b.items.length * gap);
    ceiling = b.start;
  }
  const out: number[] = [];
  for (const b of blocks) b.items.forEach((i, k) => (out[i] = b.start + k * gap));
  return out;
}

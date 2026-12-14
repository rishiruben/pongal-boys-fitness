/**
 * Pure competition helpers (no database or request access), so they are easy to test.
 */
import { addDays, daysBetween } from "./time";

export type Phase = "upcoming" | "live" | "finished";

export interface DateRange {
  startDate: string;
  endDate: string;
}

export function phaseOf(c: DateRange, today: string): Phase {
  return today < c.startDate ? "upcoming" : today > c.endDate ? "finished" : "live";
}

/** Day number (1-based, 0 before it starts), length in days, and days left after today. */
export function dayInfo(c: DateRange, today: string) {
  const totalDays = daysBetween(c.startDate, c.endDate) + 1;
  const phase = phaseOf(c, today);
  const dayNumber = phase === "upcoming" ? 0 : Math.min(totalDays, daysBetween(c.startDate, today) + 1);
  const daysLeft = phase === "live" ? daysBetween(today, c.endDate) : 0;
  return { phase, totalDays, dayNumber, daysLeft };
}

/** "Dec 1 – Jan 14". */
export function rangeLabel(c: DateRange): string {
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${fmt(c.startDate)} – ${fmt(c.endDate)}`;
}

/** A random 4-digit code that isn't in `taken`. */
export function pickCode(taken: Set<string>, rnd: () => number = () => Math.floor(Math.random() * 10000)): string {
  for (let i = 0; i < 200; i++) {
    const code = String(rnd()).padStart(4, "0").slice(-4);
    if (!taken.has(code)) return code;
  }
  for (let n = 0; n < 10000; n++) {
    const code = String(n).padStart(4, "0");
    if (!taken.has(code)) return code;
  }
  throw new Error("No free competition codes left");
}

export function isCode(v: string): boolean {
  return /^\d{4}$/.test(v);
}

/** First and last day of a calendar month (monthIndex 0–11). */
export function monthRange(year: number, monthIndex: number): DateRange {
  const start = `${year}-${String(monthIndex + 1).padStart(2, "0")}-01`;
  const next = monthIndex === 11 ? `${year + 1}-01-01` : `${year}-${String(monthIndex + 2).padStart(2, "0")}-01`;
  return { startDate: start, endDate: addDays(next, -1) };
}

export interface MonthOption extends DateRange {
  key: string;
  label: string;
  year: number;
  started: boolean;
}

/** This month and the next two, for the "A month" choice. */
export function monthOptions(today: string): MonthOption[] {
  const [y, m] = today.split("-").map(Number);
  return [0, 1, 2].map((i) => {
    const monthIndex = (m - 1 + i) % 12;
    const year = y + Math.floor((m - 1 + i) / 12);
    const r = monthRange(year, monthIndex);
    const label = new Date(`${r.startDate}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
    return { key: r.startDate.slice(0, 7), label, year, started: r.startDate <= today, ...r };
  });
}

/** Which of someone's competitions to show: their pick if still theirs, else the live one that started last, else the next upcoming, else the latest finished. */
export function chooseCompetition<T extends { competition: { id: string } & DateRange }>(list: T[], today: string, preferredId?: string | null): T | null {
  if (preferredId) {
    const pick = list.find((m) => m.competition.id === preferredId);
    if (pick) return pick;
  }
  const by = (p: Phase) => list.filter((m) => phaseOf(m.competition, today) === p);
  const live = by("live").sort((a, b) => b.competition.startDate.localeCompare(a.competition.startDate));
  if (live[0]) return live[0];
  const upcoming = by("upcoming").sort((a, b) => a.competition.startDate.localeCompare(b.competition.startDate));
  if (upcoming[0]) return upcoming[0];
  const finished = by("finished").sort((a, b) => b.competition.endDate.localeCompare(a.competition.endDate));
  return finished[0] ?? null;
}

/** Date helpers. All "local dates" are YYYY-MM-DD strings in a given IANA timezone. */

export function isValidTimeZone(tz: string | null | undefined): tz is string {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Calendar date (YYYY-MM-DD) of an instant in a timezone. */
export function localDate(instant: Date, timeZone: string): string {
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}

/**
 * Calendar date of a timestamp string, preferring the UTC offset written in the string
 * itself (e.g. "2026-12-12T07:00:00-05:00" or "2026-12-12 07:00:00 -0500") because that
 * is the wall clock the athlete actually saw. Falls back to `timeZone`.
 */
export function localDateOfTimestamp(raw: string, timeZone: string): string | null {
  const instant = parseTimestamp(raw);
  if (!instant) return null;
  const m = raw.trim().match(/^(\d{4}-\d{2}-\d{2})[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*([+-]\d{2}:?\d{2})$/);
  if (m) return m[1];
  return localDate(instant, timeZone);
}

/**
 * Parse ISO-8601 and Health Auto Export style ("yyyy-MM-dd HH:mm:ss Z") timestamps.
 * Returns null for anything unparseable.
 */
export function parseTimestamp(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    const ms = raw > 1e12 ? raw : raw * 1000;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? null : d;
  }
  let s = String(raw).trim();
  // "2026-12-12 07:00:00 -0500" -> "2026-12-12T07:00:00-05:00"
  const hae = s.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}(?::\d{2})?)\s*([+-])(\d{2}):?(\d{2})$/);
  if (hae) s = `${hae[1]}T${hae[2]}${hae[3]}${hae[4]}:${hae[5]}`;
  // "2026-12-12 07:00:00" (no zone) -> treat as UTC rather than server-local.
  else if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) s = s.replace(" ", "T") + "Z";
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week containing `date` (weeks run Monday–Sunday). */
export function weekStart(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  return addDays(date, -dow);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000);
}

export function formatDay(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

/** "Dec 21": a day without its weekday, for the ends of a chart. */
export const shortDay = (date: string) => formatDay(date).replace(/^\w+, /, "");

/** "Today", "Yesterday" or "Sat, Dec 19", for grouping lists by day. */
export function relativeDay(date: string, today: string): string {
  if (date === today) return "Today";
  return date === addDays(today, -1) ? "Yesterday" : formatDay(date);
}

export function timeAgo(when: Date, now = new Date()): string {
  const s = Math.max(0, Math.round((now.getTime() - when.getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

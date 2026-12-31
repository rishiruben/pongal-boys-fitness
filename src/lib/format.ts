export function pts(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

export function duration(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

export function km(m: number | null | undefined): string | null {
  if (!m || m <= 0) return null;
  const k = m / 1000;
  return `${k >= 10 ? k.toFixed(1) : k.toFixed(2)} km`;
}

export function steps(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/** Two letters for everyone, so Rishi and Raxen don't both read "R". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]].map((p) => Array.from(p)[0]) : Array.from(parts[0]).slice(0, 2);
  return letters.join("").toUpperCase();
}

/** First names for narrow columns. People who share one become "Sachin K", and keep the full name if that's shared too. */
export function shortNames(names: string[]): string[] {
  const words = names.map((n) => n.trim().split(/\s+/));
  const tries = [words.map((w) => w[0]), words.map((w) => (w.length > 1 ? `${w[0]} ${Array.from(w[w.length - 1])[0]}` : w[0]))];
  return names.map((name, i) => tries.find((t) => t.filter((x) => x.toLowerCase() === t[i].toLowerCase()).length === 1)?.[i] ?? name);
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Hard spaces, so a line never ends between a number and its unit. */
export const noBreak = (s: string) => s.replaceAll(" ", "\u00a0");

/** "8.94 km in 37 min", or just "30 min" for sports scored by time, where a phone logs a few stray metres. */
export function workoutAmount(kind: { mode: "distance" | "duration" }, distanceM: number | null | undefined, durationSec: number): string {
  return noBreak([kind.mode === "distance" ? km(distanceM) : null, duration(durationSec)].filter(Boolean).join(" in "));
}

/** "Easy run, 8.94 km in 37 min" or "Gym, 30 min". */
export function workoutLine(label: string, kind: { mode: "distance" | "duration" }, distanceM: number | null | undefined, durationSec: number): string {
  return `${label}, ${workoutAmount(kind, distanceM, durationSec)}`;
}

/** What an activity earns: "1 per 3 km", "1 per 240 m" or "7 per hour". */
export function rateText(k: { mode: "distance" | "duration"; perPoint: number }): string {
  if (k.mode === "duration") return `${Math.round(60 / k.perPoint)} per hour`;
  if (k.perPoint === 1) return "1 per km";
  return k.perPoint < 1 ? `1 per ${Math.round(k.perPoint * 1000)} m` : `1 per ${k.perPoint} km`;
}

export const SOURCE_LABEL: Record<string, string> = {
  strava: "Strava",
  apple: "Apple Health",
  android: "Health Connect",
  manual: "added by hand",
  phone: "phone",
};

/** What a workout earned, beside it in a list. */
export const earned = (s: { points: number; inSteps?: boolean }) => (s.inSteps ? "in steps" : `+${pts(s.points)}`);

/** What double points are called when the organiser gives them no name. */
export const DOUBLE_LABEL = "Double points";

/** "Comeback mode: points count double." */
export function doubleLine(name: string): string {
  return name === DOUBLE_LABEL ? "Points count double." : `${name}: points count double.`;
}

/** How far one total is from another, in words: "3.2 points behind Arjun". */
export function gapLine(total: number, other: number, name: string): string {
  const gap = Math.round((total - other) * 10) / 10;
  if (gap === 0) return `level with ${name}`;
  return `${pts(Math.abs(gap))} ${Math.abs(gap) === 1 ? "point" : "points"} ${gap > 0 ? "ahead of" : "behind"} ${name}`;
}

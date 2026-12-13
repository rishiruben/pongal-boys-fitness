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

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = Array.from(parts[0])[0] ?? "";
  const last = parts.length > 1 ? (Array.from(parts[parts.length - 1])[0] ?? "") : "";
  return (first + last).toUpperCase();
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

/** "Easy run, 8.94 km in 37 min" or "Strength, 30 min". */
export function workoutLine(label: string, distanceM: number | null | undefined, durationSec: number): string {
  const d = km(distanceM);
  const t = duration(durationSec);
  return d ? `${label}, ${d} in ${t}` : `${label}, ${t}`;
}

export const SOURCE_LABEL: Record<string, string> = {
  strava: "Strava",
  apple: "Apple Health",
  android: "Health Connect",
  manual: "added by hand",
  phone: "phone",
};

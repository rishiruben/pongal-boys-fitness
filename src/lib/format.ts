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

export function medal(rank: number): string {
  return rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : String(rank);
}

export const SOURCE_LABEL: Record<string, string> = {
  strava: "Strava",
  apple: "Apple Health",
  android: "Health Connect",
  manual: "added by hand",
  phone: "phone",
};

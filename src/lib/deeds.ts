import { getKind } from "./activities";
import { duration, pts, steps } from "./format";

/** What someone did on one day, in a line. */
export interface Deed {
  /** The sport that earned the most, for the icon. Null when it was only steps, or nothing. */
  kind: string | null;
  /** Empty when nothing was logged. */
  text: string;
}

interface Workout {
  kindKey: string;
  distanceM: number | null;
  durationSec: number;
  points: number;
}

/** One person's day: "Running 8.9 km, Gym 45 min, 5,121 steps". Two runs are added up. */
export function dayDeed(workouts: Workout[], stepCount: number): Deed {
  const sports = new Map<string, { metres: number; sec: number; points: number }>();
  for (const w of workouts) {
    const s = sports.get(w.kindKey) ?? { metres: 0, sec: 0, points: 0 };
    sports.set(w.kindKey, { metres: s.metres + (w.distanceM ?? 0), sec: s.sec + w.durationSec, points: s.points + w.points });
  }
  const ranked = [...sports].sort((a, b) => b[1].points - a[1].points);
  const parts = ranked.map(([key, s]) => {
    const kind = getKind(key);
    return `${kind.label} ${kind.mode === "distance" && s.metres > 0 ? `${Math.round(s.metres / 100) / 10} km` : duration(s.sec)}`;
  });
  if (stepCount > 0) parts.push(`${steps(stepCount)} steps`);
  return { kind: ranked[0]?.[0] ?? null, text: parts.join(", ") };
}

/** A team's day: who scored, best first. */
export function teamDeed(members: { name: string; points: number }[]): Deed {
  const scored = members.filter((m) => m.points > 0).sort((a, b) => b.points - a.points);
  return { kind: null, text: scored.map((m) => `${m.name} ${pts(m.points)}`).join(", ") };
}

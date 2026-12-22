export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export interface Spring {
  /** NaN until it has been somewhere, so it never flies in from 0. */
  x: number;
  v: number;
}

export const newSpring = (): Spring => ({ x: Number.NaN, v: 0 });

/** Moves `s` towards `to` over `dt` milliseconds, like a damped spring. Returns whether it is still on its way. */
export function spring(s: Spring, to: number, dt: number, snap = false, stiffness = 230, damping = 26): boolean {
  if (snap || Number.isNaN(s.x)) {
    s.x = to;
    s.v = 0;
    return false;
  }
  // Small steps keep a stiff spring steady after a slow frame.
  for (let left = Math.min(64, dt) / 1000; left > 0; left -= 0.008) {
    const h = Math.min(0.008, left);
    s.v += (stiffness * (to - s.x) - damping * s.v) * h;
    s.x += s.v * h;
  }
  if (Math.abs(to - s.x) > 0.05 || Math.abs(s.v) > 1) return true;
  s.x = to;
  s.v = 0;
  return false;
}

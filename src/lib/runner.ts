/**
 * How a runner moves, as plain geometry: a point in the stride goes in, a list of tapered bones comes
 * out. Everything is in metres, with x across the lane, y forward and z up from the ground.
 */

export type Point = readonly [x: number, y: number, z: number];

export interface Bone {
  from: Point;
  to: Point;
  /** Radius at each end. */
  r0: number;
  r1: number;
  part: "limb" | "shorts" | "shoe";
}

export interface Body {
  bones: Bone[];
  /** Outline of the vest. */
  vest: Point[];
  chest: Point;
  head: Point;
}

/** Joint angles in degrees at every tenth of a stride, smoothed into a loop. The foot lands at 0 and leaves the ground at about 0.38. */
const loop = (degrees: number[]) => (u: number) => {
  const x = (((u % 1) + 1) % 1) * 10;
  const i = Math.floor(x);
  const f = x - i;
  const [a, b, c, d] = [9, 0, 1, 2].map((k) => degrees[(i + k) % 10]);
  return (Math.PI / 180) * (b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))));
};
const hipAngle = loop([34, 27, 12, -4, -16, -6, 18, 40, 52, 46]);
const kneeAngle = loop([14, 34, 36, 26, 16, 52, 94, 106, 76, 32]);
const ankleAngle = loop([-14, 7, 24, 10, -30, -25, -12, -4, 2, 0]);

type Side = readonly [forward: number, up: number];
const along = (angle: number): Side => [Math.sin(angle), -Math.cos(angle)];
const from = (p: Side, dir: Side, by: number): Side => [p[0] + dir[0] * by, p[1] + dir[1] * by];

/** One leg from the hip down, and its lowest point. */
function legAt(u: number, effort: number) {
  const thigh = hipAngle(u) * effort;
  const shin = thigh - kneeAngle(u) * effort;
  const foot = along(shin + Math.PI / 2 + ankleAngle(u) * effort);
  const knee = from([0, 0], along(thigh), 0.44);
  const ankle = from(knee, along(shin), 0.41);
  const sole = from(ankle, along(shin), 0.035);
  const heel = from(sole, foot, -0.045);
  const toe = from(sole, foot, 0.15);
  return { knee, ankle, heel, toe, low: Math.min(heel[1] - 0.046, toe[1] - 0.037) };
}

/** A whole runner at `u` (0 to 1) of their stride. `effort` goes from 0, standing still, to 1, a full run. */
export function bodyAt(u: number, effort: number): Body {
  const legs = [legAt(u, effort), legAt(u + 0.5, effort)];
  const air = (((u % 0.5) + 0.5) % 0.5) - 0.38;
  const hip = -Math.min(legs[0].low, legs[1].low) + (air > 0 ? 0.05 * effort * Math.sin((Math.PI * air) / 0.12) : 0);
  const lean = 0.04 + 0.17 * effort;
  const neckY = 0.5 * Math.sin(lean);
  const neckZ = hip + 0.5 * Math.cos(lean);
  const twist = 0.2 * effort * Math.cos(2 * Math.PI * u);
  const bones: Bone[] = [];
  const bone = (part: Bone["part"], a: Point, r0: number, b: Point, r1: number) => bones.push({ part, from: a, r0, to: b, r1 });

  legs.forEach((leg, side) => {
    const s = side ? 1 : -1;
    const x = s * 0.088;
    const at = (p: Side): Point => [x, p[0], hip + p[1]];
    const calf: Side = [leg.knee[0] + (leg.ankle[0] - leg.knee[0]) * 0.32, leg.knee[1] + (leg.ankle[1] - leg.knee[1]) * 0.32];
    bone("limb", [x, 0, hip], 0.086, at(leg.knee), 0.055);
    bone("limb", at(leg.knee), 0.05, at(calf), 0.057);
    bone("limb", at(calf), 0.057, at(leg.ankle), 0.034);
    bone("shoe", at(leg.heel), 0.047, at(leg.toe), 0.038);
    bone("shorts", [x, 0, hip + 0.01], 0.1, at([leg.knee[0] / 2, leg.knee[1] / 2]), 0.086);
    // Each arm swings with the opposite leg.
    const swing = Math.cos(2 * Math.PI * (u + (side ? 0 : 0.5)));
    const upper = effort * (-0.16 + 0.64 * swing);
    const lower = upper + 0.18 + effort * (1.45 + 0.16 * swing);
    const shoulder: Point = [s * 0.172, neckY + s * 0.172 * twist, neckZ - 0.05];
    const elbow: Point = [s * 0.285, shoulder[1] + Math.sin(upper) * 0.26, shoulder[2] - Math.cos(upper) * 0.26];
    const hand: Point = [s * (0.285 - 0.09 * effort), elbow[1] + Math.sin(lower) * 0.21, elbow[2] - Math.cos(lower) * 0.21];
    bone("limb", shoulder, 0.06, elbow, 0.042);
    bone("limb", elbow, 0.042, hand, 0.038);
  });
  bone("shorts", [-0.055, 0, hip + 0.04], 0.1, [0.055, 0, hip + 0.04], 0.1);
  bone("limb", [0, neckY, neckZ], 0.056, [0, neckY + 0.03, neckZ + 0.1], 0.05);

  /** Half the vest: distance from the middle, how far up the back, and height. */
  const edge = [
    [0.12, 1, neckZ - 0.012],
    [0.15, 0.86, neckZ - 0.14],
    [0.115, 0.45, hip + 0.2],
    [0.128, 0.1, hip + 0.07],
  ];
  const corner = (x: number, up: number, z: number): Point => [x, neckY * up + x * twist * up, z];
  return {
    bones,
    vest: [...edge.map(([x, up, z]) => corner(x, up, z)), ...edge.toReversed().map(([x, up, z]) => corner(-x, up, z))],
    chest: [0, neckY * 0.62 - 0.1, hip + 0.325],
    head: [0, neckY + 0.05, neckZ + 0.188],
  };
}

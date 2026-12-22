import { clamp } from "./motion";

/** A runner on the canvas, as an obstacle for name tags. */
export interface Figure {
  /** Middle of the head. */
  x: number;
  y: number;
  /** Half its width and height. */
  headW: number;
  headH: number;
  /** Half the width of the body, and where the feet are. */
  bodyW: number;
  feet: number;
}

export interface Tag {
  x: number;
  y: number;
  w: number;
  /** Which of the spots around the head it took. */
  spot: number;
}

export const TAG_HEIGHT = 20;
const EDGE = 8;

/** Around the head, as an offset from just above it. The last two are beside it, on the left and right. */
const SPOTS = [0, -8, -16, -24, -34, -46].flatMap((dy) => [0, -8, 8, -16, 16, -24, 24, -34, 34, -46, 46].map((dx) => [dx, dy]));
const LEFT = SPOTS.length;
const RIGHT = LEFT + 1;

const covered = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/**
 * Finds a spot near its runner's head for every name tag, where it covers no other tag, no one's
 * head and as little of anyone's body as it can. `widths` has a tag's width for each figure, or
 * null when that figure has none. `before` is each figure's last spot, so tags don't flicker
 * between two that are equally good.
 */
export function placeTags(figures: Figure[], widths: (number | null)[], width: number, before: number[]): (Tag | null)[] {
  const tags: (Tag | null)[] = figures.map(() => null);
  const at = (f: Figure, w: number, spot: number): [number, number] => {
    if (spot >= LEFT) return [f.x + (spot === LEFT ? -1 : 1) * (w / 2 + f.headW + 4), f.y];
    const [dx, dy] = SPOTS[spot];
    return [clamp(f.x + dx, w / 2 + EDGE, width - w / 2 - EDGE), f.y - f.headH - TAG_HEIGHT / 2 - 5 + dy];
  };
  const cost = (i: number, w: number, spot: number) => {
    const f = figures[i];
    const [x, y] = at(f, w, spot);
    const [left, right, top, bottom] = [x - w / 2, x + w / 2, y - TAG_HEIGHT / 2, y + TAG_HEIGHT / 2];
    if (left < EDGE - 0.01 || right > width - EDGE + 0.01 || top < 2) return Number.POSITIVE_INFINITY;
    let sum = Math.abs(x - f.x) * 0.35 + Math.max(0, f.y - f.headH - TAG_HEIGHT / 2 - 5 - y) * 0.45 + (spot >= LEFT ? 6 : 0) - (spot === before[i] ? 3 : 0);
    tags.forEach((t, k) => {
      if (!t || k === i) return;
      const across = covered(left - 2, right + 2, t.x - t.w / 2, t.x + t.w / 2);
      if (across && Math.abs(t.y - y) < TAG_HEIGHT + 2) sum += 200 + across;
    });
    figures.forEach((o, k) => {
      if (k === i) return;
      if (covered(left, right, o.x - o.headW, o.x + o.headW) && covered(top, bottom, o.y - o.headH, o.y + o.headH)) sum += 60;
      sum += (120 * covered(left, right, o.x - o.bodyW, o.x + o.bodyW) * covered(top, bottom, o.y + o.headH, o.feet)) / (w * TAG_HEIGHT);
    });
    return sum;
  };
  // The first round fills in one tag at a time; the rest let each one move out of the way of the others.
  for (let round = 0; round < 4; round++) {
    figures.forEach((f, i) => {
      const w = widths[i];
      if (w === null) return;
      let best = 0;
      let least = Number.POSITIVE_INFINITY;
      for (let spot = 0; spot <= RIGHT; spot++) {
        const c = cost(i, w, spot);
        if (c < least) [best, least] = [spot, c];
      }
      const [x, y] = at(f, w, best);
      tags[i] = { x, y, w, spot: best };
    });
  }
  return tags;
}

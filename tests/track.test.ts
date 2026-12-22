import assert from "node:assert/strict";
import test from "node:test";
import { bodyAt } from "../src/lib/runner";
import { createTrack, type TrackFrame } from "../src/lib/track";
import { niceStep } from "../src/lib/race";
import { placeTags, TAG_HEIGHT } from "../src/lib/tags";

Object.assign(globalThis, { window: { devicePixelRatio: 2 } });

/** A canvas that draws nothing and writes down every piece of text. */
function fakeCanvas() {
  const texts: { text: string; x: number; y: number; font: string }[] = [];
  const state: Record<string, unknown> = {};
  const g = new Proxy(state, {
    get(_, key: string) {
      if (key in state) return state[key];
      if (key === "measureText") return (text: string) => ({ width: text.length * 7.4 });
      if (key === "createLinearGradient") return () => ({ addColorStop() {} });
      if (key === "fillText") return (text: string, x: number, y: number) => texts.push({ text, x, y, font: String(state.font) });
      return () => {};
    },
  });
  return { canvas: { getContext: () => g } as unknown as HTMLCanvasElement, texts };
}

const look = { page: "#ffffff", ink: "#15171c", soft: "#565b67", ground: "#f1f3f8", track: "#dfe4ee", line: "#ffffff" };
const NAMES = ["Karthik", "Arjun", "Vikram", "Suresh", "You", "Pradeep", "Balasubraman\u2026", "Dinesh"];

function still(totals: number[], width = 390) {
  const { canvas, texts } = fakeCanvas();
  const runners = totals.map((_, i) => ({ tag: NAMES[i], colour: "#2457c5" }));
  const track = createTrack(canvas, { runners, me: Math.min(4, totals.length - 1), totals, step: niceStep(Math.max(...totals) - Math.min(...totals), 4.5), days: 10, dayMs: 780, width, height: 376, look, font: "sans" });
  const order = totals.map((_, i) => i).sort((a, b) => totals[b] - totals[a]);
  const frame: TrackFrame = { totals, today: totals.map(() => 0), pace: totals.map(() => 5), order, numbers: totals.map((_, i) => `no ${i + 1}`), chase: false, ran: 0 };
  const busy = track.draw(frame, 16, false);
  return { track, frame, texts, busy, tags: texts.filter((t) => t.font.startsWith("650 13px")) };
}

/** The same "random" races every time. */
function races(count: number, people: number): number[][] {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => Array.from({ length: people }, () => Math.round(random() * 1800) / 10).sort((a, b) => b - a));
}

for (const [people, width] of [[2, 390], [3, 390], [6, 390], [6, 320], [8, 390], [8, 360]]) {
  test(`every name tag is readable at rest: ${people} people on a ${width} px phone`, () => {
    let touching = 0;
    const all = races(300, people);
    for (const totals of all) {
      const { tags } = still(totals, width);
      assert.equal(tags.length, people);
      const boxes = tags.map((t) => ({ ...t, w: t.text.length * 7.4 + 14 }));
      for (const b of boxes) assert.ok(b.x - b.w / 2 >= 7.9 && b.x + b.w / 2 <= width - 7.9 && b.y - 4.5 >= TAG_HEIGHT / 2 && b.y < 376, `${b.text} is cut off at ${b.x}, ${b.y}`);
      if (boxes.some((a, i) => boxes.some((b, k) => k > i && Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < TAG_HEIGHT))) touching++;
    }
    assert.ok(touching <= all.length * 0.01, `tags touch in ${touching} of ${all.length} races`);
  });
}

test("a track at rest has nothing left to animate", () => {
  assert.equal(still([154.1, 124.2, 105.7, 99.3, 93.3, 48.6]).busy, false);
  assert.equal(still([0, 0, 0]).busy, true); // people at the start line straighten up first
});

test("a replay starts with everyone standing on the line, tags apart", () => {
  const { track, frame, texts } = still([154.1, 124.2, 105.7, 99.3, 93.3, 48.6]);
  texts.length = 0;
  const zero = frame.totals.map(() => 0);
  track.draw({ ...frame, totals: zero, today: zero, chase: true, ran: 0.01 }, 16, false);
  const tags = texts.filter((t) => t.font.startsWith("650 13px")).map((t) => ({ ...t, w: t.text.length * 7.4 + 14 }));
  assert.equal(tags.length, 6);
  tags.forEach((a, i) => tags.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= TAG_HEIGHT, `${a.text} touches ${b.text}`)));
});

test("the leader's name sits above their head, however many lanes there are", () => {
  for (const totals of [[323.2, 253.4], [150, 90, 20], [154.1, 124.2, 105.7, 99.3, 93.3, 48.6]]) {
    const { tags, texts } = still(totals);
    const [name] = tags.filter((t) => t.text === "Karthik");
    const vest = texts.find((t) => t.text === "no 1")!;
    assert.ok(Math.abs(name.x - vest.x) < 26 && name.y < vest.y, `${name.x}, ${name.y} against ${vest.x}, ${vest.y}`);
  }
});

test("tapping a runner finds them", () => {
  const { track, tags } = still([150, 90, 20]);
  tags.forEach((t) => assert.equal(NAMES[track.at(t.x, t.y - 4) ?? -1], t.text));
  assert.equal(track.at(5, 5), undefined);
});

test("a replay draws from start to finish without a broken number", () => {
  const { track, frame } = still([154.1, 124.2, 105.7, 99.3, 93.3, 48.6]);
  for (let t = 0; t <= 200; t++) {
    const totals = frame.totals.map((v) => (v * t) / 200);
    track.draw({ ...frame, totals, today: totals.map((v) => v / 10), chase: true, ran: 0.05 }, 16, false);
  }
});

test("one tag on its own sits right above the head", () => {
  const figure = { x: 200, y: 200, headW: 10, headH: 12, bodyW: 16, feet: 300 };
  assert.deepEqual(placeTags([figure], [50], 390, [0]), [{ x: 200, y: 173, w: 50, spot: 0 }]);
  assert.deepEqual(placeTags([figure], [null], 390, [0]), [null]);
});

test("a running body always has its lowest foot near the ground", () => {
  for (let k = 0; k < 40; k++) {
    const { bones, head } = bodyAt(k / 40, 1);
    const low = Math.min(...bones.filter((b) => b.part === "shoe").flatMap((b) => [b.from[2] - b.r0, b.to[2] - b.r1]));
    assert.ok(low > -0.01 && low < 0.07, `foot at ${low} m`);
    assert.ok(head[2] > 1.4 && head[2] < 1.8);
  }
});

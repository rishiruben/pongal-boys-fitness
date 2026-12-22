/**
 * Draws the race as a running track: everyone has a lane, and points move them forward, so a gap on the
 * track is a gap in points. Two shots: at rest from high up with everyone in the picture, and in the
 * replay from just behind you. Nothing here knows about React or the page around the canvas.
 */
import { clamp, mix, newSpring, spring } from "./motion";
import { bodyAt, type Point } from "./runner";
import { placeTags, TAG_HEIGHT } from "./tags";

export interface TrackRunner {
  /** On the name tag. */
  tag: string;
  /** Vest, tag and painted stretch, as #rrggbb. */
  colour: string;
}

/** The page's own colours, as #rrggbb. */
export interface TrackLook {
  page: string;
  ink: string;
  soft: string;
  ground: string;
  track: string;
  line: string;
}

export interface TrackFrame {
  /** Points for each runner at this moment. */
  totals: number[];
  /** How many of them they earned on the day shown: the painted stretch behind them. */
  today: number[];
  /** What each runner earns on the whole of that day, which sets how fast they run. */
  pace: number[];
  /** Runners, best first. */
  order: number[];
  /** On each runner's vest. */
  numbers: string[];
  /** Film from behind you, or from above. */
  chase: boolean;
  /** Days of the race since the last frame, so slow motion slows the legs too. 0 outside a replay. */
  ran: number;
}

export interface Track {
  /** Draws one moment, `dt` milliseconds after the last. `snap` skips the easing. Returns true while something is still settling. */
  draw(f: TrackFrame, dt: number, snap: boolean): boolean;
  /** The runner at this spot on the canvas. */
  at(x: number, y: number): number | undefined;
}

interface TrackOptions {
  /** The first gets the lane on the right, beside the distance numbers. */
  runners: TrackRunner[];
  /** Your place in that list, or -1 when you aren't racing. */
  me: number;
  /** Where everyone stands today, in points, and how many points apart the lines across the track are. */
  totals: number[];
  step: number;
  days: number;
  /** How long a day lasts in the replay. */
  dayMs: number;
  width: number;
  height: number;
  look: TrackLook;
  font: string;
}

/** A place on the canvas, the size of a metre there, and how far away it is. */
type Spot = readonly [x: number, y: number, metre: number, away: number];

const TURN = 2 * Math.PI;
/** The resting camera: how far it looks down, and the size of the furthest runner next to the nearest. */
const TILT = 0.56;
const KEEP = 0.62;
/** Nothing nearer to the camera than this is drawn. */
const NEAREST = 0.4;
/** Where in the stride each runner is caught when the picture is still. There is always a foot on the ground. */
const POSES = [0.34, 0.86, 0.31, 0.84, 0.37, 0.88];
const MY_POSE = 0.35;

const rgb = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
const blend = (a: string, b: string, u: number) => {
  const to = rgb(b);
  return `#${rgb(a).map((v, k) => Math.round(mix(v, to[k], u)).toString(16).padStart(2, "0")).join("")}`;
};
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Black or white, whichever reads better on this colour. */
const inkOn = (hex: string) => (luminance(hex) > 0.18 ? "#14151a" : "#ffffff");

export function createTrack(canvas: HTMLCanvasElement, options: TrackOptions): Track {
  const { runners, me, step, width: W, height: H, look, font } = options;
  const g = canvas.getContext("2d");
  if (!g) return { draw: () => false, at: () => undefined };
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);

  // ---- colours ----
  const dark = luminance(look.page) < 0.2;
  const tint = dark ? 0.2 : 0.14;
  const myLane = me < 0 ? look.track : blend(look.track, runners[me].colour, tint);
  const colours = {
    limb: blend(look.ink, look.track, dark ? 0.2 : 0.06),
    limbFar: blend(look.ink, look.track, dark ? 0.46 : 0.3),
    band: blend(look.ground, look.ink, dark ? 0.05 : 0.04),
    painted: me < 0 ? blend(look.track, look.soft, 0.4) : blend(myLane, runners[me].colour, 0.5),
    who: runners.map(({ colour }) => ({ vest: colour, shorts: blend(colour, dark ? "#000000" : look.ink, dark ? 0.42 : 0.46), on: inkOn(colour) })),
  };

  // ---- the track ----
  const n = runners.length;
  /** Lane width in metres. A real track has 1.22; two or three lanes get more, to fill the picture. */
  const LANE = n > 3 ? 1.22 : 1.7;
  const half = (n * LANE) / 2;
  const laneX = (i: number) => half - LANE * (i + 0.5);
  /** Who the replay follows. */
  const hero = Math.max(0, me);
  /** The replay is filmed from the outside, looking across the other lanes. */
  const side = laneX(hero) < 0 ? 1 : -1;
  /** Metres for one point in the replay, so an average day is run at about 8 metres a second. */
  const average = options.totals.reduce((sum, v) => sum + v, 0) / n / Math.max(1, options.days);
  const stretch = clamp((8.2 * options.dayMs) / 1000 / Math.max(0.1, average), 0.06, 1.2);
  /** Points between the numbers painted on your lane. */
  const mark = [5, 10, 20, 50, 100, 200, 500].find((v) => v * stretch >= 5) ?? 1000;

  // ---- the resting camera: far enough back that everyone fits, big enough to see who is who ----
  const metre = Math.min(76, (W - 56) / (n * LANE));
  const range = (H - 64 - 1.57 * metre) / (metre * Math.sin(TILT) * KEEP);
  const back = (KEEP * range * Math.cos(TILT)) / (1 - KEEP);
  const lens = metre * back;
  /** The replay is composed for a 390 px phone and scales with the picture. */
  const zoom = clamp(Math.min(W / 390, H / 376), 0.8, 1.3);

  // ---- what carries over between frames ----
  /** 0 is the resting camera, 100 the replay's. */
  const shot = newSpring();
  const strides = runners.map((_, i) => {
    const pose = i === me ? MY_POSE : POSES[(i + 1) % POSES.length];
    return { u: pose, pose, effort: 1, was: Number.NaN, tag: 1, spot: 0, tagX: Number.NaN, tagY: Number.NaN };
  });
  /** Where each runner and name tag can be tapped. */
  let taps: { i: number; x: number; w: number; top: number; bottom: number }[] = [];
  /** The camera for the frame being drawn. */
  const cam = { x: 0, y: 0, z: 0, sinTilt: 0, cosTilt: 1, sinTurn: 0, cosTurn: 1, lens: 1, ox: 0, oy: 0 };

  /** A point as the camera sees it: right, up and away. */
  const view = ([x, y, z]: Point): Point => {
    const dx = x - cam.x;
    const dy = y - cam.y;
    const dz = z - cam.z;
    const ahead = dx * cam.sinTurn + dy * cam.cosTurn;
    return [dx * cam.cosTurn - dy * cam.sinTurn, ahead * cam.sinTilt + dz * cam.cosTilt, ahead * cam.cosTilt - dz * cam.sinTilt];
  };
  const project = ([right, up, away]: Point): Spot => [cam.ox + (right * cam.lens) / away, cam.oy - (up * cam.lens) / away, cam.lens / away, away];
  const see = (x: number, y: number, z = 0): Spot | null => {
    const v = view([x, y, z]);
    return v[2] < NEAREST ? null : project(v);
  };

  /** Fills a rectangle on the ground, cut off where it passes under the camera. */
  const quad = (x0: number, x1: number, y0: number, y1: number) => {
    const corners = [view([x0, y0, 0]), view([x1, y0, 0]), view([x1, y1, 0]), view([x0, y1, 0])];
    const kept: Point[] = [];
    corners.forEach((a, k) => {
      const b = corners[(k + 1) % 4];
      const inView = a[2] >= NEAREST;
      if (inView) kept.push(a);
      if (inView !== b[2] >= NEAREST) {
        const u = (NEAREST - a[2]) / (b[2] - a[2]);
        kept.push([mix(a[0], b[0], u), mix(a[1], b[1], u), NEAREST]);
      }
    });
    if (kept.length < 3) return;
    g.beginPath();
    kept.forEach((p, k) => {
      const [x, y] = project(p);
      if (k) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.closePath();
    g.fill();
  };

  /** Paints a number on the ground, strip by strip so it lies flat. */
  const paintNumber = (text: string, x: number, y: number, width: number, length: number) => {
    const strips = 8;
    const em = 74;
    g.font = `700 100px ${font}`;
    g.textAlign = "center";
    g.fillStyle = colours.painted;
    const textWidth = g.measureText(text).width;
    for (let k = 0; k < strips; k++) {
      const near = y + (length * k) / strips;
      const far = y + (length * (k + 1)) / strips;
      const [a, b, c, d] = [see(x - width / 2, near), see(x + width / 2, near), see(x + width / 2, far), see(x - width / 2, far)];
      if (!a || !b || !c || !d) continue;
      g.save();
      g.beginPath();
      // Strips overlap a little, or hairlines show between them.
      g.moveTo(a[0], a[1] + 0.4);
      g.lineTo(b[0], b[1] + 0.4);
      g.lineTo(c[0], c[1] - 0.4);
      g.lineTo(d[0], d[1] - 0.4);
      g.closePath();
      g.clip();
      const [ux, uy] = [(b[0] - a[0]) / textWidth, (b[1] - a[1]) / textWidth];
      const [vx, vy] = [(a[0] - d[0]) / (em / strips), (a[1] - d[1]) / (em / strips)];
      const base = 2 - (em * k) / strips;
      g.transform(ux, uy, vx, vy, a[0] + (ux * textWidth) / 2 - vx * base, a[1] + (uy * textWidth) / 2 - vy * base);
      g.fillText(text, 0, 0);
      g.restore();
    }
  };

  /** Fills one tapered limb: two circles and the straight edges that touch both. */
  const limb = (a: Spot, ra: number, b: Spot, rb: number) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dx, dy);
    g.beginPath();
    if (length <= Math.abs(ra - rb) + 0.01) {
      const big = ra > rb ? a : b;
      g.arc(big[0], big[1], Math.max(ra, rb), 0, TURN);
    } else {
      const angle = Math.atan2(dy, dx);
      const touch = Math.acos((ra - rb) / length);
      g.arc(a[0], a[1], ra, angle + touch, angle - touch + TURN);
      g.arc(b[0], b[1], rb, angle - touch, angle + touch);
      g.closePath();
    }
    g.fill();
  };

  /** Draws a runner and the shadow under them. `flat` is how squashed a circle on the ground looks. Returns the middle of their head. */
  const drawRunner = (i: number, x: number, y: number, size: number, number: string, flat: number): readonly [number, number] | null => {
    const { u, effort } = strides[i];
    const { vest, shorts, on } = colours.who[i];
    const body = bodyAt(u, effort);
    const at = (p: Point) => see(x + p[0] * size, y + p[1] * size, p[2] * size);
    const chest = at(body.chest);
    const head = at(body.head);
    const feet = see(x, y);
    if (!chest || !head || !feet) return null;
    const alpha = g.globalAlpha;
    g.globalAlpha = alpha * (dark ? 0.45 : 0.16);
    g.fillStyle = dark ? "#000000" : look.ink;
    g.beginPath();
    g.ellipse(feet[0], feet[1], 0.34 * size * feet[2], 0.34 * size * feet[2] * flat, 0, 0, TURN);
    g.fill();
    g.globalAlpha = alpha;

    const parts: { away: number; draw: () => void }[] = [];
    for (const bone of body.bones) {
      const a = at(bone.from);
      const b = at(bone.to);
      if (!a || !b) continue;
      const away = (a[3] + b[3]) / 2;
      parts.push({
        // Shoes and shorts are worn over the leg, so they count as a little nearer.
        away: away - (bone.part === "shoe" ? 0.12 : bone.part === "shorts" ? 0.05 : 0) * size,
        draw: () => {
          g.fillStyle = bone.part === "shoe" ? "#ffffff" : bone.part === "shorts" ? shorts : blend(colours.limb, colours.limbFar, clamp((away - chest[3]) / (0.5 * size), 0, 1));
          limb(a, bone.r0 * size * a[2], b, bone.r1 * size * b[2]);
        },
      });
    }
    parts.push({
      away: chest[3] + 0.02 * size,
      draw: () => {
        g.fillStyle = g.strokeStyle = vest;
        g.lineWidth = 0.05 * size * chest[2];
        g.lineJoin = "round";
        g.beginPath();
        body.vest.forEach((p, k) => {
          const s = at(p);
          if (!s) return;
          if (k) g.lineTo(s[0], s[1]);
          else g.moveTo(s[0], s[1]);
        });
        g.closePath();
        g.fill();
        g.stroke();
        const px = 0.27 * size * chest[2];
        if (px <= 7) return;
        g.fillStyle = on;
        g.font = `700 ${px.toFixed(1)}px ${font}`;
        g.textAlign = "center";
        g.fillText(number, chest[0], chest[1] + px * 0.35);
      },
    });
    parts.push({
      away: head[3] - 0.05 * size,
      draw: () => {
        const r = size * head[2];
        g.save();
        g.fillStyle = colours.limb;
        g.beginPath();
        g.ellipse(head[0], head[1], 0.11 * r, 0.132 * r, 0, 0, TURN);
        g.fill();
        g.clip();
        // The headband
        g.strokeStyle = vest;
        g.lineWidth = 0.05 * r;
        g.beginPath();
        g.ellipse(head[0], head[1] - 0.035 * r, 0.12 * r, 0.12 * r * flat, 0, 0, Math.PI);
        g.stroke();
        g.restore();
      },
    });
    parts.sort((a, b) => b.away - a.away).forEach((p) => p.draw());
    return [head[0], head[1]];
  };

  const draw: Track["draw"] = (f, dt, snap) => {
    let busy = spring(shot, f.chase ? 100 : 0, dt, snap, 30, 11);
    const c = clamp(shot.x / 100, 0, 1);
    /** 0 at rest, 1 in the replay, and anything in between while the camera moves. */
    const e = c * c * (3 - 2 * c);
    /** At rest people are drawn larger than life, or they'd be hard to tell apart. */
    const size = mix(1.34, 1, e);

    // Back to the start is a cut: people and tags are in place at once, and only the camera moves.
    const cut = snap || strides.some((s, i) => f.totals[i] < s.was - 1e-4);

    // ---- legs ----
    strides.forEach((s, i) => {
      const moving = f.totals[i] - s.was > 1e-4;
      s.was = f.totals[i];
      const effort = f.totals[i] <= 0 || (f.ran > 0 && f.pace[i] <= 0) ? 0 : 1;
      s.effort += (effort - s.effort) * (cut ? 1 : Math.min(1, dt / 140));
      if (Math.abs(effort - s.effort) > 0.01) busy = true;
      else s.effort = effort;
      if (moving) {
        const speed = (f.pace[i] * stretch * 1000) / options.dayMs;
        s.u += f.ran > 0 ? ((f.ran * options.dayMs) / 1000) * (1.2 + 0.11 * Math.min(9, speed)) : (1.6 * dt) / 1000;
        busy = true;
      } else {
        // Coast to the nearest still pose. Left and right look alike, so that is never more than a quarter stride away.
        const home = s.pose + Math.round((s.u - s.pose) * 2) / 2;
        if (cut || Math.abs(home - s.u) < 0.002) s.u = home;
        else {
          s.u += (home - s.u) * Math.min(1, dt / 160);
          busy = true;
        }
      }
    });

    // ---- camera ----
    // Low enough to show where the last runner's painted stretch begins.
    const last = Math.min(...f.totals.map((v, i) => v - f.today[i]));
    const span = Math.max(1, Math.max(...f.totals) - last);
    const resting = Math.min(0.5, range / span);
    /** Metres for one point. */
    const q = resting * (stretch / resting) ** e;
    const away = back * (8 / back) ** e;
    const tilt = mix(TILT, 0.4, e);
    const turn = 0.16 * side * e;
    cam.sinTilt = Math.sin(tilt);
    cam.cosTilt = Math.cos(tilt);
    cam.sinTurn = Math.sin(turn);
    cam.cosTurn = Math.cos(turn);
    cam.lens = lens * ((470 * zoom) / lens) ** e;
    cam.ox = mix(W / 2 - 16, W / 2 - side * 34 * zoom, e);
    cam.oy = mix(H - 32, H - 85 * zoom, e);
    cam.x = laneX(hero) * e - cam.sinTurn * away * cam.cosTilt;
    cam.y = mix(last * q - (range - span * resting) * 0.35, f.totals[hero] * q, e) - cam.cosTurn * away * cam.cosTilt;
    cam.z = e + away * cam.sinTilt;
    const sky = Math.max(0, cam.oy - cam.lens * Math.tan(tilt));
    const flat = Math.max(0.12, cam.sinTilt);
    /** Calls `f` for every multiple of `every` points from the camera to `metres` ahead of it. */
    const each = (every: number, metres: number, paint: (points: number) => void) => {
      if (every * q < 0.25) return; // too close together to see from here
      for (let v = Math.ceil(cam.y / q / every) * every; v * q < cam.y + metres; v += every) paint(v);
    };

    // ---- ground ----
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, W, H);
    g.fillStyle = look.ground;
    g.fillRect(0, sky, W, H - sky);
    if (e > 0.02) {
      // Bands beside the track, so speed shows.
      g.globalAlpha = e;
      g.fillStyle = colours.band;
      each(2 * mark, 130, (v) => {
        quad(-half - 90, -half, v * q, (v + mark) * q);
        quad(half, half + 90, v * q, (v + mark) * q);
      });
      g.globalAlpha = 1;
    }
    const near = cam.y - 2;
    const far = cam.y + 420;
    g.fillStyle = look.track;
    quad(-half, half, near, far);
    if (me >= 0) {
      g.fillStyle = myLane;
      quad(laneX(me) - LANE / 2, laneX(me) + LANE / 2, near, far);
    }
    // The day's points: each lane is painted from where its runner started the day, stronger towards their feet.
    runners.forEach(({ colour }, i) => {
      if (f.today[i] <= 0) return;
      const x = laneX(i);
      const base = i === me ? myLane : look.track;
      const from = (f.totals[i] - f.today[i]) * q;
      const to = f.totals[i] * q;
      const start = see(x, Math.max(from, cam.y + 1.2));
      const end = see(x, to);
      if (!end) return;
      if (start) {
        const wash = g.createLinearGradient(start[0], start[1], end[0], end[1]);
        wash.addColorStop(0, blend(base, colour, 0.2));
        wash.addColorStop(1, blend(base, colour, i === me ? 0.8 : 0.66));
        g.fillStyle = wash;
      } else g.fillStyle = blend(base, colour, 0.6);
      quad(x - LANE / 2, x + LANE / 2, from, to);
    });
    g.fillStyle = look.line;
    if (e > 0.02) {
      g.globalAlpha = 0.5 * e;
      each(mark, 90, (v) => {
        if (v % step) quad(-half, half, v * q - 0.03, v * q + 0.03);
      });
      g.globalAlpha = 1;
    }
    for (let k = 0; k <= n; k++) quad(-half + k * LANE - 0.028, -half + k * LANE + 0.028, near, far);
    each(step, 130, (v) => {
      const edge = see(half, v * q);
      const shown = edge && edge[1] >= sky + 44;
      // At rest the lines stop at the first one nobody has reached yet.
      if (v < 0 || (e < 0.5 && (!shown || v - step >= Math.max(...f.totals)))) return;
      const thick = v ? 0.05 : 0.12;
      g.fillStyle = look.line;
      quad(-half, half, v * q - thick, v * q + thick);
      if (!shown || e > 0.5) return;
      // The number stands beside the track. Whoever leans over it from the next lane hides it completely, not half.
      const number = v ? String(v) : "Start";
      g.font = `600 13px ${font}`;
      const [lx, ly] = [Math.min(edge[0] + 7, W - g.measureText(number).width - 8), edge[1]];
      const hidden = runners.some((_, i) => {
        const at = see(laneX(i), f.totals[i] * q);
        return at && lx < at[0] + 0.36 * size * at[2] && ly < at[1] && ly + 6 > at[1] - 1.8 * size * at[2];
      });
      if (hidden) return;
      g.globalAlpha = 1 - 2 * e;
      g.fillStyle = look.soft;
      g.textAlign = "left";
      g.fillText(number, lx, ly + 4.5);
      g.globalAlpha = 1;
    });
    if (e > 0.3) {
      each(mark, 40, (v) => {
        if (v <= 0) return;
        // Fades in far away, and out as you reach it.
        g.globalAlpha = clamp((e - 0.3) * 2, 0, 1) * clamp((cam.y + 40 - v * q) / 14, 0, 1) * clamp((v * q - f.totals[hero] * q - 0.1) / 0.9, 0, 1);
        paintNumber(String(v), laneX(hero), v * q, Math.min(1.14, 0.38 * String(v).length), 1.5);
      });
      g.globalAlpha = 1;
    }
    // The picture fades into the page at both ends.
    const [r, gr, b] = rgb(look.page);
    const fade = (from: number, to: number) => {
      const wash = g.createLinearGradient(0, from, 0, to);
      wash.addColorStop(0, `rgba(${r},${gr},${b},1)`);
      wash.addColorStop(1, `rgba(${r},${gr},${b},0)`);
      g.fillStyle = wash;
      g.fillRect(0, Math.min(from, to), W, Math.abs(to - from));
    };
    fade(sky, sky + 46);
    fade(H, H - 26);

    // ---- runners, far to near ----
    const seated = runners.flatMap((_, i) => {
      const x = laneX(i);
      const y = f.totals[i] * q;
      const at = see(x, y);
      return at && at[1] < H + 30 ? [{ i, x, y, at, alpha: 1, head: null as readonly [number, number] | null }] : [];
    });
    seated.sort((a, b) => b.at[3] - a.at[3]);
    const boxes = seated.map(({ at }) => ({ left: at[0] - 0.27 * size * at[2], right: at[0] + 0.27 * size * at[2], top: at[1] - 0.6 * size * at[2], bottom: at[1] }));
    seated.forEach((s, k) => {
      if (s.i !== me) {
        // Someone running in front of a rival would hide them, so in the replay they turn see-through.
        const box = boxes[k];
        const hides = seated.slice(0, k).some((t, j) => {
          if (t.i === me) return false;
          const across = Math.min(box.right, boxes[j].right) - Math.max(box.left, boxes[j].left);
          const down = Math.min(box.bottom, boxes[j].bottom) - Math.max(box.top, boxes[j].top);
          return across > 0.45 * (box.right - box.left) && down > 0.35 * (box.bottom - box.top);
        });
        // Nobody is cut off at the ankles: they fade as their feet leave the picture.
        s.alpha = clamp((H + 30 - s.at[1]) / 60, 0, 1) * (hides ? 1 - 0.62 * e : 1);
      }
      g.globalAlpha = s.alpha;
      s.head = drawRunner(s.i, s.x, s.y, size, f.numbers[s.i], flat);
    });

    // ---- name tags: everyone at rest, and in the replay only you and whoever is just ahead or behind ----
    const named = seated.toReversed().flatMap(({ i, at, head, alpha }) => (head ? [{ i, at, head, alpha }] : []));
    const place = f.order.indexOf(hero);
    g.font = `650 13px ${font}`;
    g.textAlign = "center";
    const tags = placeTags(
      named.map(({ at, head }) => ({ x: head[0], y: head[1], headW: 0.12 * size * at[2], headH: 0.14 * size * at[2], bodyW: 0.28 * size * at[2], feet: at[1] })),
      named.map(({ i }) => (e > 0.3 && Math.abs(f.order.indexOf(i) - place) > 1 && strides[i].tag < 0.05 ? null : g.measureText(runners[i].tag).width + 14)),
      W,
      named.map(({ i }) => strides[i].spot),
    );
    taps = [];
    const pills: (() => void)[] = [];
    named.forEach(({ i, head, alpha, at }, k) => {
      const stride = strides[i];
      const wanted = e > 0.3 && Math.abs(f.order.indexOf(i) - place) > 1 ? 0 : 1;
      stride.tag += (wanted - stride.tag) * (cut ? 1 : Math.min(1, dt / 120));
      if (Math.abs(wanted - stride.tag) > 0.02) busy = true;
      else stride.tag = wanted;
      const tag = tags[k];
      if (!tag) return;
      stride.spot = tag.spot;
      // The tag rides with the head, and glides when it takes another spot.
      const [dx, dy] = [tag.x - head[0], tag.y - head[1]];
      const ease = cut || Number.isNaN(stride.tagX) ? 1 : Math.min(1, dt / 110);
      stride.tagX = ease === 1 ? dx : stride.tagX + (dx - stride.tagX) * ease;
      stride.tagY = ease === 1 ? dy : stride.tagY + (dy - stride.tagY) * ease;
      if (Math.abs(dx - stride.tagX) + Math.abs(dy - stride.tagY) > 0.3) busy = true;
      if (stride.tag < 0.03) return;
      const [x, y] = [head[0] + stride.tagX, head[1] + stride.tagY];
      const { colour } = runners[i];
      const { w } = tag;
      taps.push({ i, x, w, top: y - TAG_HEIGHT / 2 - 4, bottom: y + TAG_HEIGHT / 2 + 4 });
      g.globalAlpha = Math.min(stride.tag, alpha);
      g.strokeStyle = colour;
      g.lineWidth = 1.25;
      // A tag that had to move away is tied to its runner.
      const crown = head[1] - 0.14 * size * at[2];
      if (crown - (y + TAG_HEIGHT / 2) > 12 || (Math.abs(stride.tagX) > w / 2 + 2 && y < crown)) {
        g.beginPath();
        g.moveTo(clamp(head[0], x - w / 2 + 8, x + w / 2 - 8), y + TAG_HEIGHT / 2);
        g.lineTo(head[0], crown - 1);
        g.stroke();
      }
      pills.push(() => {
        g.globalAlpha = Math.min(stride.tag, alpha);
        g.strokeStyle = colour;
        g.fillStyle = i === me ? colour : look.page;
        g.beginPath();
        g.arc(x - w / 2 + TAG_HEIGHT / 2, y, TAG_HEIGHT / 2, Math.PI / 2, 1.5 * Math.PI);
        g.arc(x + w / 2 - TAG_HEIGHT / 2, y, TAG_HEIGHT / 2, -Math.PI / 2, Math.PI / 2);
        g.closePath();
        g.fill();
        if (i !== me) g.stroke();
        g.fillStyle = i === me ? colours.who[i].on : look.ink;
        g.fillText(runners[i].tag, x, y + 4.5);
      });
    });
    // On top of every tie, so no line runs through a name.
    pills.forEach((paint) => paint());
    g.globalAlpha = 1;
    // A name wins over a body behind it, and a near body over a far one.
    for (const { i, at, head } of named) taps.push({ i, x: at[0], w: Math.max(36, 0.5 * size * at[2]), top: head[1] - 14, bottom: at[1] + 10 });
    return busy;
  };

  return { draw, at: (x, y) => taps.find((t) => Math.abs(t.x - x) <= t.w / 2 && y >= t.top && y <= t.bottom)?.i };
}

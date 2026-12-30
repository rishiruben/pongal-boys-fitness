"use client";

import { useState } from "react";
import { getKind, pickerKinds, STEPS_DAILY_CAP, STEPS_PER_POINT } from "@/lib/activities";
import { duration, pts, steps } from "@/lib/format";
import { KIND_ICON } from "@/lib/icons";
import { ACTIVE_DAY_POINTS, activityPoints, stepPoints } from "@/lib/scoring";
import Icon from "./Icon";

const STEPS = "steps";
const CHOICES = [{ key: STEPS, label: "Steps" }, ...pickerKinds().filter((k) => k.common)];

/** Rounded up to the slider's next stop. */
const up = (n: number, step: number) => Math.round(Math.ceil(n / step - 1e-9) * step * 10) / 10;

function scale(key: string, times: number) {
  const kind = key === STEPS ? null : getKind(key);
  const perPoint = (kind?.perPoint ?? STEPS_PER_POINT) / times;
  const cap = (kind?.cap ?? STEPS_DAILY_CAP) * times;
  /** Points at the right-hand end. Past 20 the marks get too thin to read. */
  const marks = Math.min(cap, 20);
  const step = !kind ? 250 : kind.mode === "duration" ? 5 : perPoint < 0.5 ? 0.1 : 0.5;
  // Starts at the amount that makes a day count, which is the thing people want to know.
  return { cap, marks, step, max: up(perPoint * marks, step), start: up(perPoint * ACTIVE_DAY_POINTS, step) };
}

/** Pick an activity, slide to an amount, and see the points it earns. Uses the same scoring as the Board, doubled for someone whose points count double. */
export default function PointsCalculator({ double = false }: { double?: boolean }) {
  const times = double ? 2 : 1;
  const [key, setKey] = useState(STEPS);
  const [amount, setAmount] = useState(() => scale(STEPS, times).start);
  const { cap, marks, step, max } = scale(key, times);
  const kind = key === STEPS ? null : getKind(key);
  const byKm = kind?.mode === "distance";
  const once = kind ? activityPoints({ type: key, durationSec: byKm ? 0 : amount * 60, distanceM: byKm ? amount * 1000 : null }).points : stepPoints(amount);
  const earned = Math.round(once * times * 10) / 10;
  const shown = !kind ? `${steps(amount)} steps` : `${kind.label}, ${byKm ? `${amount} km` : duration(amount * 60)}`;
  const verdict =
    earned >= cap
      ? kind
        ? "The most one workout can earn."
        : "The most steps can earn in a day."
      : amount === max
        ? kind
          ? `One workout can earn up to ${cap}.`
          : `Steps can earn up to ${cap} points in a day.`
        : earned >= ACTIVE_DAY_POINTS
          ? "Enough to keep your streak going."
          : `${pts(ACTIVE_DAY_POINTS - earned)} more ${ACTIVE_DAY_POINTS - earned === 1 ? "point" : "points"} to keep your streak going.`;

  return (
    <section className="card calc">
      <div className="calc-out">
        <p>{shown}</p>
        <p>
          <b>{pts(earned)}</b> {earned === 1 ? "point" : "points"}
        </p>
      </div>
      <div className="calc-slide" data-no-swipe>
        <div className="calc-marks" aria-hidden>
          {Array.from({ length: marks }, (_, i) => (
            <i key={i} className={i < ACTIVE_DAY_POINTS ? "goal" : undefined}>
              <span style={{ "--part": Math.max(0, Math.min(1, earned - i)) } as React.CSSProperties} />
            </i>
          ))}
        </div>
        <input type="range" min={0} max={max} step={step} value={amount} onChange={(e) => setAmount(Number(e.target.value))} aria-label="Amount" aria-valuetext={`${shown}, ${pts(earned)} points`} />
      </div>
      <p className="calc-ends" aria-hidden>
        <span>0</span>
        <span style={{ left: `${(ACTIVE_DAY_POINTS / marks) * 100}%` }}>{ACTIVE_DAY_POINTS}</span>
        <span>{marks} points</span>
      </p>
      <p className="sub">{verdict}</p>
      <div className="calc-kinds" role="group" aria-label="Activity">
        {CHOICES.map((c) => (
          <button
            key={c.key}
            className={key === c.key ? "on" : undefined}
            aria-pressed={key === c.key}
            onClick={() => {
              setKey(c.key);
              setAmount(scale(c.key, times).start);
            }}
          >
            <Icon name={c.key === STEPS ? "shoe" : (KIND_ICON[c.key] ?? "activity")} size={18} />
            {c.label}
          </button>
        ))}
      </div>
    </section>
  );
}

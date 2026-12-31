"use client";

import { useState } from "react";
import { DAY_LIMIT, getKind, GOAL, minutesPerPoint, pickerKinds, STEP_BAR, STEPS_DAILY_CAP, STEPS_PER_POINT, STEPS_PER_POINT_ABOVE, type Rules } from "@/lib/activities";
import { duration, pts, steps } from "@/lib/format";
import { KIND_ICON } from "@/lib/icons";
import { activityPoints, stepPoints } from "@/lib/scoring";
import Icon from "./Icon";

const STEPS = "steps";
const CHOICES: Record<Rules, { key: string; label: string }[]> = {
  gojoe: [{ key: STEPS, label: "Steps" }, ...pickerKinds().filter((k) => k.common)],
  simple: [
    { key: STEPS, label: "Steps" },
    { key: "other", label: "Exercise" },
    { key: "walk", label: "Walk or hike" },
  ],
};

/** Rounded up to the slider's next stop. */
const up = (n: number, step: number) => Math.round(Math.ceil(n / step - 1e-9) * step * 10) / 10;

function scale(key: string, times: number, rules: Rules) {
  if (rules === "simple") {
    const step = key === STEPS ? 250 : 5;
    const amount = (points: number) => up((key === STEPS ? STEP_BAR + points * STEPS_PER_POINT_ABOVE : points * minutesPerPoint(key)) / times, step);
    // Steps start at the bar, so the knob stays above the points it earns.
    return { cap: DAY_LIMIT, marks: DAY_LIMIT, step, min: amount(0), max: amount(DAY_LIMIT), start: amount(GOAL.simple) };
  }
  const kind = key === STEPS ? null : getKind(key);
  const perPoint = (kind?.perPoint ?? STEPS_PER_POINT) / times;
  const cap = (kind?.cap ?? STEPS_DAILY_CAP) * times;
  /** Points at the right-hand end. Past 20 the marks get too thin to read. */
  const marks = Math.min(cap, 20);
  const step = !kind ? 250 : kind.mode === "duration" ? 5 : perPoint < 0.5 ? 0.1 : 0.5;
  // Starts at the amount that makes a day count, which is the thing people want to know.
  return { cap, marks, step, min: 0, max: up(perPoint * marks, step), start: up(perPoint * GOAL.gojoe, step) };
}

/** Pick an activity, slide to an amount, and see the points it earns. Uses the same scoring as the Board, doubled for someone whose points count double. */
export default function PointsCalculator({ double = false, rules }: { double?: boolean; rules: Rules }) {
  const times = double ? 2 : 1;
  const goal = GOAL[rules];
  const simple = rules === "simple";
  const [key, setKey] = useState(STEPS);
  const [amount, setAmount] = useState(() => scale(STEPS, times, rules).start);
  const { cap, marks, step, min, max } = scale(key, times, rules);
  const kind = key === STEPS ? null : getKind(key);
  const byKm = !simple && kind?.mode === "distance";
  const earned = kind
    ? Math.min(cap, Math.round(activityPoints({ type: key, durationSec: byKm ? 0 : amount * 60, distanceM: byKm ? amount * 1000 : null }, rules).points * times * 10) / 10)
    : stepPoints(amount, rules, times);
  const shown = !kind ? `${steps(amount)} steps` : `${CHOICES[rules].find((c) => c.key === key)?.label ?? kind.label}, ${byKm ? `${amount} km` : duration(amount * 60)}`;
  const verdict = () => {
    if (simple && !kind && earned === 0) return `The first ${steps(STEP_BAR / times)} steps of a day don't earn points.`;
    if (earned >= cap) return simple ? "The most a day can earn." : kind ? "The most one workout can earn." : "The most steps can earn in a day.";
    if (amount === max) return kind ? `One workout can earn up to ${cap}.` : `Steps can earn up to ${cap} points in a day.`;
    if (earned >= goal) return "Enough to keep your streak going.";
    return `${pts(goal - earned)} more ${pts(goal - earned) === "1" ? "point" : "points"} to keep your streak going.`;
  };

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
            <i key={i} className={i < goal ? "goal" : undefined}>
              <span style={{ "--part": Math.max(0, Math.min(1, earned - i)) } as React.CSSProperties} />
            </i>
          ))}
        </div>
        <input type="range" min={min} max={max} step={step} value={amount} onChange={(e) => setAmount(Number(e.target.value))} aria-label="Amount" aria-valuetext={`${shown}, ${pts(earned)} points`} />
      </div>
      <p className="calc-ends" aria-hidden>
        <span>0</span>
        <span style={{ left: `${(goal / marks) * 100}%` }}>{goal}</span>
        <span>{marks} points</span>
      </p>
      <p className="sub">{verdict()}</p>
      <div className="calc-kinds" role="group" aria-label="Activity">
        {CHOICES[rules].map((c) => (
          <button
            key={c.key}
            className={key === c.key ? "on" : undefined}
            aria-pressed={key === c.key}
            onClick={() => {
              setKey(c.key);
              setAmount(scale(c.key, times, rules).start);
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

"use client";

import { useState } from "react";
import { pts, steps as stepText } from "@/lib/format";
import { formatDay, shortDay } from "@/lib/time";
import { useScrub } from "./useScrub";

/** One bar per day against a line at the daily goal. Tap or drag across it to read any day. */
export default function DayChart({ dates, points, steps, today, goal }: { dates: string[]; points: number[]; steps: number[]; today: string; goal: number }) {
  /** The day being read, or null for the latest, so the chart moves on by itself at midnight. */
  const [picked, setPicked] = useState<number | null>(null);
  const last = dates.reduce((n, d, i) => (d <= today || points[i] > 0 ? i : n), 0);
  const at = picked ?? last;
  const scrub = useScrub({ count: dates.length, last, at, onPick: (i) => setPicked(i === last ? null : i) });
  // The line sits at half height or lower, so a day on target always looks like a real bar.
  const top = Math.max(goal * 2, ...points);
  const day = dates[at] === today ? `Today, ${shortDay(today)}` : formatDay(dates[at]);
  const value = `${pts(points[at])} ${points[at] === 1 ? "point" : "points"}`;
  const walked = steps[at] > 0 ? `${stepText(steps[at])} steps` : "";
  return (
    <div className="day-chart">
      <p className="dc-read">
        <span>{day}</span>
        <b>{value}</b>
        {walked ? <span>{walked}</span> : null}
      </p>
      <div className="dc-plot" {...scrub} aria-label="Points by day" aria-valuetext={[day, value, walked].filter(Boolean).join(", ")}>
        {dates.map((d, i) => {
          const v = points[i];
          const level = v >= goal ? "full" : v > 0 ? "some" : i > last ? "later" : "none";
          return <i key={d} className={i === at ? `${level} sel${picked === null ? "" : " lit"}` : level} style={{ "--h": v / top, "--i": i } as React.CSSProperties} />;
        })}
        <span className="dc-goal" style={{ "--h": goal / top } as React.CSSProperties}>
          <span>{goal}</span>
        </span>
      </div>
      <p className="dc-ends" aria-hidden>
        <span>{shortDay(dates[0])}</span>
        <span>{shortDay(dates[dates.length - 1])}</span>
      </p>
    </div>
  );
}

"use client";

import { useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { newSpring, spring } from "@/lib/motion";
import { momentAt, niceStep, spread, totalAt } from "@/lib/race";
import { formatDay, shortDay } from "@/lib/time";
import type { PictureProps, Shot } from "./Race";
import { useScrub } from "./useScrub";
import { useWidth } from "./useWidth";

/** The one workout that bent the chart gets a note beside it. */
export interface BigWorkout {
  /** Whose it was: a lane's id. */
  lane: string;
  /** Counting from 0. */
  day: number;
  text: string;
}

const LEFT = 20;
const TOP = 14;
const BOTTOM = 28;

/** Everyone's points added up day by day. The names on the right edge are the standings. */
export default function Season({
  ref,
  lanes,
  totals,
  me,
  dates,
  raced,
  playing,
  wake,
  big,
  picked,
  onPick,
  versus,
  onCompare,
  children,
}: PictureProps & {
  big?: BigWorkout;
  /** The day you picked, counting from 1. Null is the latest. */
  picked: number | null;
  onPick: (day: number) => void;
  /** The lane you're compared with. */
  versus: number | undefined;
  onCompare: (lane: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box);
  const [springs] = useState(() => lanes.map(newSpring));
  const [frame, setFrame] = useState<{ shot: Pick<Shot, "t" | "day" | "totals" | "order" | "places">; labels: number[] } | null>(null);

  const longest = Math.max(...lanes.map((l) => l.short.length));
  /** A few long names, as teams have, get their points on a second line. */
  const stacked = lanes.length <= 4 && longest > 9;
  /** Room for one label, and for the column of them: enough for the longest name, but about half the phone at most. */
  const label = stacked ? 44 : 25;
  const names = Math.round(Math.min(width * 0.53, Math.max(150, (stacked ? 74 : 113) + longest * 7.8)));
  const height = Math.max(288, TOP + BOTTOM + 8 + lanes.length * label);
  const floor = height - BOTTOM;
  const top = Math.max(5, ...totals.map((row) => row[raced])) * 1.04;
  const step = niceStep(top, 3.5);
  const x = (day: number) => LEFT + ((width - LEFT - names) * day) / raced;
  const y = (points: number) => floor - (points / top) * (floor - TOP);

  const settle = (shot: { totals: number[]; order: number[] }, dt: number, snap: boolean) => {
    const to = spread(
      shot.order.map((i) => y(shot.totals[i])),
      label,
      TOP + 4,
      floor - 4,
    );
    return shot.order.map((i, k) => spring(springs[i], to[k], dt, snap, 320, 32)).some(Boolean);
  };
  useImperativeHandle(ref, () => ({
    draw(shot, dt, snap) {
      const settling = settle(shot, dt, snap);
      setFrame({ shot, labels: springs.map((s) => s.x) });
      return settling;
    },
  }));
  useLayoutEffect(() => {
    if (width) wake();
  }, [width, wake]);

  const scrub = useScrub({ count: raced, last: raced - 1, at: (picked ?? raced) - 1, onPick: (i) => onPick(i + 1) });

  const shot = frame?.shot ?? momentAt(totals, raced);
  const labels = frame?.labels ?? spread(shot.order.map((i) => y(shot.totals[i])), label, TOP + 4, floor - 4).reduce<number[]>((out, v, k) => ((out[shot.order[k]] = v), out), []);
  const { t } = shot;
  const point = (day: number, points: number) => `${x(day).toFixed(1)} ${y(points).toFixed(1)}`;
  const path = (i: number, until: number, last: number) => `M${[...totals[i].slice(0, Math.ceil(until)).map((v, d) => point(d, v)), point(until, last)].join("L")}`;
  /** Your line is drawn last, on top, and whoever you're compared with just under it. */
  const rankOf = (i: number) => (i === me ? 2 : i === versus ? 1 : 0);
  const layers = lanes.map((_, i) => i).sort((a, b) => rankOf(a) - rankOf(b));
  const kind = (i: number) => (i === me ? " you" : i === versus ? " vs" : "");
  const looking = t < raced && !playing;
  const unit = (width - LEFT - names) / raced;

  return (
    <>
      <div className="season" ref={box} style={{ height }}>
        {width ? (
          <>
            <svg width={width} height={height} aria-hidden>
              {Array.from({ length: Math.floor(top / step) + 1 }, (_, k) => k * step).map((v) => (
                <g key={v}>
                  <line className="season-grid" x1={LEFT} x2={width - names} y1={y(v)} y2={y(v)} />
                  {v ? (
                    <text className="season-scale" x={LEFT} y={y(v) - 5}>
                      {v}
                    </text>
                  ) : null}
                </g>
              ))}
              {t < raced ? null : (
                <text className="season-scale" x={LEFT} y={height - 7}>
                  Start
                </text>
              )}
              {looking ? layers.map((i) => <path key={i} className={`season-line rest ${lanes[i].tone}${kind(i)}`} d={path(i, raced, totals[i][raced])} />) : null}
              {t < raced ? <line className="season-cursor" x1={x(t)} x2={x(t)} y1={TOP - 6} y2={floor} /> : null}
              {layers.map((i) => {
                const [cx, cy] = [x(t), y(shot.totals[i])];
                return (
                  <g key={i} className={lanes[i].tone}>
                    <path className="season-lead" d={`M${cx + 6} ${cy}L${Math.max(cx + 6, width - names + 9)} ${cy}L${width - names + 20} ${labels[i]}`} />
                    {i === me ? <path className="season-halo" d={path(i, t, shot.totals[i])} /> : null}
                    <path className={`season-line${kind(i)}`} d={path(i, t, shot.totals[i])} />
                  </g>
                );
              })}
              {layers.map((i) => (
                <circle key={i} className={`season-dot ${lanes[i].tone}`} cx={x(t)} cy={y(shot.totals[i])} r={i === me ? 4.25 : 2.75} />
              ))}
              <Note big={big} lanes={lanes} totals={totals} x={x} y={y} t={t} />
            </svg>
            {raced > 1 ? <div className="season-scrub" {...scrub} style={{ left: x(0.5), width: unit * raced }} aria-label="Day" aria-valuetext={formatDay(dates[(picked ?? raced) - 1])} /> : null}
            <DayLabel text={shortDay(dates[shot.day])} at={x(shot.day + 1)} min={LEFT} max={width - names} />
            <ul className={stacked ? "season-names stacked" : "season-names"} style={{ width: names - 44 }}>
              {lanes.map((l, i) => (
                <li key={l.id} className={`${l.tone}${kind(i)}`} style={{ transform: `translate(${width - names + 24}px, ${labels[i] - label / 2}px)` }}>
                  <button disabled={i === me} aria-label={i === me ? undefined : `Compare with ${l.name}`} onClick={() => onCompare(i)}>
                    <i className="disc">{shot.totals[i] > 0 ? shot.places[i] : null}</i>
                    <span>{l.short}</span>
                    <b>{shot.totals[i].toFixed(1)}</b>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
      <div className="under">
        <p>{raced < 2 ? null : lanes.length > 2 && me >= 0 ? "Drag to any day, or tap a name to compare." : "Drag to any day."}</p>
        {children}
      </div>
    </>
  );
}

/** The date under the cursor, kept inside the chart. */
function DayLabel({ text, at, min, max }: { text: string; at: number; min: number; max: number }) {
  const half = text.length * 3.6;
  return (
    <span className="season-day" style={{ transform: `translateX(${Math.min(max - half, Math.max(min + half, at))}px)` }}>
      <span>{text}</span>
    </span>
  );
}

/** Beside the steep part of the line, but only where no other line would run through the words. */
function Note({ big, lanes, totals, x, y, t }: { big?: BigWorkout; lanes: PictureProps["lanes"]; totals: number[][]; x: (day: number) => number; y: (points: number) => number; t: number }) {
  const lane = lanes.findIndex((l) => l.id === big?.lane);
  if (!big || lane < 0 || t < big.day + 0.9) return null;
  const days = totals[0].length - 1;
  const at = [x(big.day + 0.6), y(totalAt(totals[lane], big.day + 0.6))];
  const right = at[0] - 17;
  const left = right - big.text.length * 6.9;
  const unit = x(1) - x(0);
  const crossed = totals.some((row) =>
    Array.from({ length: 9 }, (_, k) => left + ((right - left) * k) / 8).some((px) => Math.abs(y(totalAt(row, Math.min(days, (px - x(0)) / unit))) - at[1]) < 13),
  );
  if (left < LEFT || crossed) return null;
  return (
    <g className={`season-note ${lanes[lane].tone}`}>
      <text x={right} y={at[1] + 4}>
        {big.text}
      </text>
      <path d={`M${at[0] - 13} ${at[1]}H${at[0]}`} />
    </g>
  );
}

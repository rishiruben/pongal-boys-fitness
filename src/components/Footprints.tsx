"use client";

import { useEffect, useState } from "react";

const toe = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
/** A bare right foot, toes up, about 20 wide and 38 tall. */
const FOOT = [
  "M12 14C17 13 20 16 19.5 21C19 25 16.5 27 17 31C17.5 36 15 39 11.5 39C8 39 6 36 6.5 32C7 28 5 25 5 20.5C5 16.5 8 14.5 12 14Z",
  toe(7.6, 8.4, 3.3),
  toe(12.9, 7, 2.1),
  toe(16.6, 8.2, 1.8),
  toe(19.6, 10.4, 1.6),
  toe(21.8, 13.3, 1.4),
].join("");

const BIG = 11;
const STRIDE = 31;
const STEP_MS = 110;

/** The big feet walk straight. The small ones take two steps for each big one, and wander a little. */
const PRINTS = [
  ...Array.from({ length: BIG }, (_, i) => ({ small: false, left: i % 2 === 0, x: 16 + i * STRIDE, y: i % 2 === 0 ? 11 : 28, turn: 0, at: i * STEP_MS })),
  ...Array.from({ length: BIG * 2 }, (_, i) => {
    const sway = Math.round(Math.sin(i * 0.75) * 25) / 10;
    return { small: true, left: i % 2 === 0, x: 9 + (i * STRIDE) / 2, y: (i % 2 === 0 ? 47 : 55) + sway, turn: Math.round(Math.cos(i * 0.75) * 9), at: (i * STEP_MS) / 2 + 60 };
  }),
];

/** Two sets of footprints, for someone whose points count double. Tap them for the reason. */
export default function Footprints() {
  const [said, setSaid] = useState(false);
  useEffect(() => {
    if (!said) return;
    const id = setTimeout(() => setSaid(false), 2600);
    return () => clearTimeout(id);
  }, [said]);
  return (
    <div className="footprints" aria-live="polite">
      <button type="button" onClick={() => setSaid(true)}>
        {said ? (
          <span className="said">Every step counts for two</span>
        ) : (
          <>
            <span className="sr-only">Big and small footprints, side by side</span>
            <svg viewBox="0 0 342 64" aria-hidden>
              {PRINTS.map((p, i) => (
                <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${90 + p.turn}) scale(${(p.left ? -1 : 1) * (p.small ? 0.34 : 0.62)} ${p.small ? 0.34 : 0.62}) translate(-12.5 -22)`}>
                  <path className={p.small ? "small" : undefined} d={FOOT} style={{ animationDelay: `${p.at}ms` }} />
                </g>
              ))}
            </svg>
          </>
        )}
      </button>
    </div>
  );
}

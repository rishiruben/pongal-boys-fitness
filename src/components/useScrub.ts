"use client";

import { useRef } from "react";

/**
 * Props for a strip of `count` equal columns, one per day, read by touch, drag or arrow keys.
 * A touch only counts once it moves sideways or lifts, so scrolling past never changes the day.
 */
export function useScrub({ count, first = 0, last, at, onPick }: { count: number; first?: number; last: number; at: number; onPick: (index: number) => void }) {
  const drag = useRef<{ x: number; y: number; on: boolean } | null>(null);
  const go = (i: number) => onPick(Math.min(last, Math.max(first, i)));
  const pick = (e: React.PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    go(Math.floor(((e.clientX - box.left) / box.width) * count));
  };
  return {
    role: "slider",
    tabIndex: 0,
    "data-no-swipe": true,
    "aria-valuemin": first + 1,
    "aria-valuemax": last + 1,
    "aria-valuenow": at + 1,
    onKeyDown: (e: React.KeyboardEvent) => {
      const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: first, End: last }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      go(to);
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      drag.current = { x: e.clientX, y: e.clientY, on: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d) return;
      const dx = Math.abs(e.clientX - d.x);
      if (!d.on && (dx < 4 || dx < Math.abs(e.clientY - d.y))) return;
      d.on = true;
      pick(e);
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      if (drag.current) pick(e);
      drag.current = null;
    },
    onPointerCancel: () => {
      drag.current = null;
    },
  } as const;
}

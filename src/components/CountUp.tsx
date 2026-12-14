"use client";

import { useEffect, useRef, useState } from "react";
import { pts, steps } from "@/lib/format";

/**
 * A number that counts up from 0 when it first appears, then glides from its old value to the
 * new one whenever the Board refreshes. Screen readers get the final value.
 */
export default function CountUp({ value, kind = "points", duration = 1300 }: { value: number; kind?: "points" | "int"; duration?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const a = from.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = (now: number) => {
      const t = reduce ? 1 : Math.min(1, (now - start) / duration);
      const v = a + (value - a) * (1 - Math.pow(1 - t, 3));
      from.current = v;
      setShown(v);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // Background tabs pause animation frames; make sure the real number lands anyway.
    const done = setTimeout(() => {
      cancelAnimationFrame(frame);
      from.current = value;
      setShown(value);
    }, duration + 400);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(done);
    };
  }, [value, duration]);
  const fmt = kind === "int" ? steps : pts;
  return (
    <>
      <span aria-hidden>{fmt(shown)}</span>
      <span className="sr-only">{fmt(value)}</span>
    </>
  );
}

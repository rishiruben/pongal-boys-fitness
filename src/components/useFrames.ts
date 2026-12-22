"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

/**
 * Runs `frame` on every animation frame for as long as it returns true, so a picture that has settled
 * costs nothing. Returns a function that starts it again.
 */
export function useFrames(frame: (dt: number) => boolean): () => void {
  const latest = useRef(frame);
  const id = useRef(0);
  useLayoutEffect(() => {
    latest.current = frame;
  });
  useEffect(
    () => () => {
      cancelAnimationFrame(id.current);
      id.current = 0;
    },
    [],
  );
  return useCallback(() => {
    if (id.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      // A phone that was locked mid-replay carries on where it was.
      const dt = Math.min(64, Math.max(0, now - last));
      last = now;
      id.current = latest.current(dt) ? requestAnimationFrame(tick) : 0;
    };
    id.current = requestAnimationFrame(tick);
  }, []);
}

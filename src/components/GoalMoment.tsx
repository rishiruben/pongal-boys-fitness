"use client";

import { useEffect, useRef } from "react";
import { burst } from "@/lib/burst";

const KEY = "showup-goal-day";

/** Celebrates once a day, on this device, the first time today's goal is seen closed. */
export default function GoalMoment({ done, day, children }: { done: boolean; day: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!done) return;
    try {
      if (localStorage.getItem(KEY) === day) return;
    } catch {
      return; // storage is blocked, so there is no way to celebrate only once
    }
    // Wait for the bar to finish filling.
    const id = setTimeout(() => {
      if (!ref.current) return;
      localStorage.setItem(KEY, day);
      burst(ref.current, { count: 30, distance: 34, length: 12 });
    }, 1300);
    return () => clearTimeout(id);
  }, [done, day]);
  return (
    <div ref={ref} className="goal-moment">
      {children}
    </div>
  );
}

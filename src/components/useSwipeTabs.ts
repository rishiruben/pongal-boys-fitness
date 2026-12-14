"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Touches this close to the screen edge belong to the phone (Safari's back gesture, Android's back swipe). */
const EDGE_PX = 24;
/** How far the finger must travel, as a share of the screen width, to change tab on release. */
const COMMIT_SHARE = 0.28;
/** A quick flick changes tab even when it's short: at least this far, at least this fast. */
const FLICK_PX = 40;
const FLICK_PX_PER_MS = 0.45;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Swipes that start on these are the control's own gesture, not a tab change. */
function canSwipeFrom(target: EventTarget | null, main: HTMLElement): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest("input, textarea, select, [contenteditable], [data-no-swipe], dialog")) return false;
  for (let el: Element | null = target; el && el !== main; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1) {
      const o = getComputedStyle(el).overflowX;
      if (o === "auto" || o === "scroll") return false;
    }
  }
  return true;
}

/**
 * Swipe left for the next tab and right for the previous one. The page follows the finger,
 * and the new page slides in from the side it came from. Only on the tab pages themselves.
 */
export function useSwipeTabs(tabs: readonly string[], path: string, onGo: (href: string) => void) {
  const router = useRouter();
  /** Direction of a swipe waiting for its page: 1 = next tab, -1 = previous. */
  const pending = useRef(0);

  // The new page has arrived: slide it in from the side the person swiped towards.
  useEffect(() => {
    const dir = pending.current;
    if (!dir) return;
    pending.current = 0;
    const main = document.querySelector("main");
    if (!main) return;
    main.style.transform = "";
    main.style.opacity = "";
    if (reducedMotion()) return;
    main.animate(
      [
        { transform: `translateX(${dir * 48}px)`, opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 220, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
    );
  }, [path]);

  useEffect(() => {
    const index = tabs.indexOf(path);
    const main = document.querySelector("main");
    if (index < 0 || !main) return;

    let start: { x: number; y: number; t: number } | null = null;
    let axis: "x" | "y" | null = null;
    let dx = 0;
    let stuck: ReturnType<typeof setTimeout> | undefined;

    const clear = () => {
      main.style.transform = "";
      main.style.opacity = "";
    };
    const springBack = () => {
      const from = main.style.transform;
      const opacity = main.style.opacity || "1";
      clear();
      if (from && !reducedMotion()) {
        main.animate([{ transform: from, opacity }, { transform: "none", opacity: 1 }], { duration: 180, easing: "ease-out" });
      }
    };
    const follow = (x: number) => {
      if (reducedMotion()) return;
      main.style.transform = `translateX(${x}px)`;
      main.style.opacity = String(1 - Math.min(Math.abs(x) / window.innerWidth, 0.4));
    };

    const onStart = (e: TouchEvent) => {
      start = null;
      axis = null;
      dx = 0;
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      if (t.clientX < EDGE_PX || t.clientX > window.innerWidth - EDGE_PX) return;
      if (!canSwipeFrom(e.target, main)) return;
      start = { x: t.clientX, y: t.clientY, t: performance.now() };
    };

    const onMove = (e: TouchEvent) => {
      if (!start) return;
      if (e.touches.length !== 1) {
        start = null;
        springBack();
        return;
      }
      const t = e.touches[0];
      const mx = t.clientX - start.x;
      const my = t.clientY - start.y;
      if (!axis) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        axis = Math.abs(mx) > Math.abs(my) * 1.3 ? "x" : "y";
        if (axis === "y") {
          start = null; // a scroll, not a swipe
          return;
        }
      }
      dx = mx;
      const hasTarget = Boolean(tabs[index + (dx < 0 ? 1 : -1)]);
      follow(hasTarget ? dx * 0.6 : dx * 0.15); // stiff at the first and last tab
    };

    const onEnd = () => {
      if (!start || axis !== "x") {
        start = null;
        return;
      }
      const elapsed = Math.max(performance.now() - start.t, 1);
      start = null;
      const dir = dx < 0 ? 1 : -1;
      const href = tabs[index + dir];
      const far = Math.abs(dx) > window.innerWidth * COMMIT_SHARE;
      const flick = Math.abs(dx) > FLICK_PX && Math.abs(dx) / elapsed > FLICK_PX_PER_MS;
      if (href && (far || flick)) {
        pending.current = dir;
        onGo(href);
        router.push(href);
        // If the page never arrives, don't leave this one pushed aside.
        stuck = setTimeout(() => {
          if (pending.current) {
            pending.current = 0;
            springBack();
          }
        }, 2500);
      } else {
        springBack();
      }
    };

    const onCancel = () => {
      if (start && axis === "x") springBack();
      start = null;
    };

    main.addEventListener("touchstart", onStart, { passive: true });
    main.addEventListener("touchmove", onMove, { passive: true });
    main.addEventListener("touchend", onEnd, { passive: true });
    main.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      clearTimeout(stuck);
      main.removeEventListener("touchstart", onStart);
      main.removeEventListener("touchmove", onMove);
      main.removeEventListener("touchend", onEnd);
      main.removeEventListener("touchcancel", onCancel);
    };
  }, [tabs, path, router, onGo]);
}

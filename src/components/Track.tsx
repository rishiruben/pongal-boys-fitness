"use client";

import { useRouter } from "next/navigation";
import { useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { listNames } from "@/lib/format";
import { momentAt, niceStep, trackLanes } from "@/lib/race";
import { formatDay } from "@/lib/time";
import { createTrack, type Track as Drawing } from "@/lib/track";
import type { PictureProps } from "./Race";
import { useMedia } from "./useMedia";
import { useWidth } from "./useWidth";

/** More lanes than this and nobody can be told apart on a phone. */
const MOST_LANES = 8;

/** The race as a running track, drawn on a canvas by lib/track. */
export default function Track({ ref, lanes, totals, me, dates, raced, live, playing, wake, dayMs, children }: PictureProps & { dayMs: number }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const probe = useRef<HTMLElement>(null);
  const clock = useRef<HTMLParagraphElement>(null);
  const call = useRef<HTMLParagraphElement>(null);
  const drawing = useRef<Drawing | null>(null);
  /** Who was ahead of you in the last frame of the replay. */
  const ahead = useRef<number[] | null>(null);
  const width = useWidth(box);
  const night = useMedia("(prefers-color-scheme: dark)");
  const router = useRouter();

  /** Who has a lane, best first when the page opened. The rest of this file counts in lanes. */
  const [cast] = useState(() => {
    const { order } = momentAt(totals, raced);
    return trackLanes(order, order.indexOf(me), MOST_LANES);
  });
  const mine = cast.indexOf(me);
  const finals = cast.map((i) => totals[i][raced]);
  const step = niceStep(Math.max(...finals) - Math.min(...finals), 4.5);

  // Redrawn from scratch when the size, the colours or the scores change. It costs less than a frame.
  const scores = finals.join(" ");
  useLayoutEffect(() => {
    if (!width || !box.current || !canvas.current || !probe.current) return;
    const el = probe.current;
    const { fontFamily } = getComputedStyle(box.current);
    /** Theme colours are written as light and dark pairs, so only the browser knows which one applies. */
    const hex = (colour: string, tone = "") => {
      el.className = tone;
      el.style.color = colour;
      const parts = getComputedStyle(el).color;
      const [r, g, b] = parts.match(/[\d.]+/g)!.map((v) => Math.round(Number(v) * (parts.startsWith("color(") ? 255 : 1)));
      return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    };
    drawing.current = createTrack(canvas.current, {
      runners: cast.map((i) => ({ tag: lanes[i].short.length > 14 ? `${lanes[i].short.slice(0, 13)}\u2026` : lanes[i].short, colour: hex("var(--c)", lanes[i].tone) })),
      me: mine,
      totals: scores.split(" ").map(Number),
      step,
      days: raced,
      dayMs,
      width,
      height: box.current.clientHeight,
      look: { page: hex("var(--bg)"), ink: hex("var(--ink)"), soft: hex("var(--ink-2)"), ground: hex("var(--ground)"), track: hex("var(--track)"), line: hex("var(--track-line)") },
      font: fontFamily,
    });
    wake();
    // The canvas uses a system font until the page's own has loaded.
    document.fonts.ready.then(wake);
  }, [width, night, scores, step, cast, lanes, mine, raced, dayMs, wake]);

  const shout = (text: string, lost: boolean) => {
    const el = call.current;
    if (!el) return;
    el.textContent = text;
    el.dataset.lost = String(lost);
    el.animate(
      [
        { opacity: 0, transform: "translateY(12px) scale(0.9)" },
        { opacity: 1, transform: "none", offset: 0.14 },
        { opacity: 1, transform: "none", offset: 0.8 },
        { opacity: 0, transform: "none" },
      ],
      { duration: 1700, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
  };

  useImperativeHandle(ref, () => ({
    draw(shot, dt, snap) {
      if (!drawing.current || !box.current || !clock.current) return false;
      const { replaying } = shot;
      const at = (list: number[]) => cast.map((i) => list[i]);
      const order = shot.order.filter((i) => cast.includes(i)).map((i) => cast.indexOf(i));
      // Once it's over, a painted stretch for the last day would mean nothing.
      const today = live || replaying ? at(shot.today) : cast.map(() => 0);
      const settling = drawing.current.draw(
        { totals: at(shot.totals), today, pace: at(shot.pace), order, numbers: cast.map((i) => (shot.totals[i] > 0 ? String(shot.places[i]) : "")), chase: replaying, ran: shot.ran },
        dt,
        snap,
      );

      box.current.toggleAttribute("data-replay", replaying);
      // The heading above says which day of the competition it is; the picture says which date.
      const date = dates[shot.day] ? formatDay(dates[shot.day]) : "";
      if (date !== clock.current.textContent) clock.current.textContent = date;
      const front = mine < 0 ? [] : order.slice(0, order.indexOf(mine));
      if (replaying && ahead.current && shot.t > 0.9) {
        const passed = ahead.current.filter((i) => !front.includes(i));
        const lost = front.filter((i) => !ahead.current!.includes(i));
        const names = (list: number[]) => listNames(list.map((i) => lanes[cast[i]].short));
        if (passed.length) shout(`You passed ${names(passed)}`, false);
        else if (lost.length) shout(`${names(lost)} passed you`, true);
      }
      ahead.current = replaying ? front : null;
      return settling;
    },
  }));

  const caption = !raced
    ? ["Everyone starts from the same line."]
    : playing
      ? ["The numbers are points.", "The painted part was earned that day."]
      : [`${step} points between lines.`, live && cast.some((i) => lanes[i].daily[raced - 1] > 0) ? "The painted part was earned today." : "", cast.length < lanes.length ? `Showing ${cast.length} of ${lanes.length}: the leader and the people around you.` : ""];
  return (
    <>
      <div className="track" ref={box}>
        <canvas
          ref={canvas}
          aria-hidden
          onClick={(e) => {
            if (playing) return;
            const area = e.currentTarget.getBoundingClientRect();
            const hit = drawing.current?.at(e.clientX - area.left, e.clientY - area.top);
            const href = hit === undefined ? undefined : lanes[cast[hit]].href;
            if (href) router.push(href);
          }}
        />
        <p className="track-day" ref={clock} aria-hidden />
        <p className="track-call" ref={call} aria-hidden />
        <i ref={probe} hidden />
      </div>
      <div className="under">
        <p>
          {caption.filter(Boolean).map((line) => (
            <span key={line}>{line} </span>
          ))}
        </p>
        {children}
      </div>
    </>
  );
}

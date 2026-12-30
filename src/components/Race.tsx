"use client";

import { startTransition, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { setRaceView } from "@/app/actions";
import type { RaceView } from "@/lib/appearance";
import type { Deed } from "@/lib/deeds";
import { gapLine, ordinal, pts } from "@/lib/format";
import { clamp, mix } from "@/lib/motion";
import { momentAt, replayClock, runningTotals, type Moment, type ReplayClock } from "@/lib/race";
import { shortDay } from "@/lib/time";
import Icon from "./Icon";
import { DayList, Standings } from "./RaceLists";
import Season, { type BigWorkout } from "./Season";
import Track from "./Track";
import { useFrames } from "./useFrames";
import { useMedia } from "./useMedia";

/** One person, or one team when there are teams. */
export interface RaceLane {
  id: string;
  name: string;
  /** For name tags and labels: "You", a first name, or a team's name. */
  short: string;
  /** Class that sets the lane's colour (--c). */
  tone: string;
  me: boolean;
  href?: string;
  /** Points for each day so far, day 1 first, and what earned them. */
  daily: number[];
  deeds: Deed[];
  /** Nothing has ever synced, so there is no score to show yet. */
  waiting: boolean;
  /** Set when this person's points count double: the name shown for it. */
  double?: string | null;
}

/** One frame of the race, for a picture to draw. Every list follows the lanes. */
export interface Shot extends Moment {
  /** What each lane earns on the whole of that day. */
  pace: number[];
  replaying: boolean;
  /** Days of the race since the last frame. 0 outside a replay. */
  ran: number;
}

export interface Picture {
  /** Draws a frame, `dt` milliseconds after the last. `snap` skips the easing. Returns true while something is still settling. */
  draw(shot: Shot, dt: number, snap: boolean): boolean;
}

export interface PictureProps {
  ref: React.Ref<Picture>;
  lanes: RaceLane[];
  /** Running totals for each lane, with a leading 0. */
  totals: number[][];
  /** Your lane, or -1 when you aren't in the race. */
  me: number;
  /** Every date of the competition, and how many of them have started. */
  dates: string[];
  raced: number;
  /** Still being raced, so the last day is today. */
  live: boolean;
  playing: boolean;
  /** Asks for frames until the picture settles. */
  wake: () => void;
  /** The replay button. */
  children: React.ReactNode;
}

const VIEWS: { key: RaceView; label: string }[] = [
  { key: "track", label: "Track" },
  { key: "season", label: "Season" },
];

/** People who have never synced would sit on the start line and push everyone else together, so they only show in the lists. */
function racing(lanes: RaceLane[]): RaceLane[] {
  const going = lanes.filter((l) => !l.waiting);
  return going.length > 1 ? going : lanes;
}

const SEEN = "showup-seen";

/** Where everyone stood when this device last showed this race. */
function lastSeen(race: string): Record<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(SEEN) ?? "null");
    return saved?.race === race ? saved.totals : {};
  } catch {
    return {};
  }
}

function remember(race: string, totals: Record<string, number>) {
  try {
    localStorage.setItem(SEEN, JSON.stringify({ race, totals }));
  } catch {
    // Storage is blocked, so every visit starts from the end of yesterday.
  }
}

/**
 * The race, shown as a running track or as a season chart. This owns the time (now, a day you picked,
 * or a replay) and the words around the picture; the two pictures only draw the moment they are given.
 */
export default function Race({
  id,
  title,
  lanes: everyone,
  dates,
  raced,
  live,
  headline,
  status,
  view,
  today,
  goal,
  big,
}: {
  id: string;
  title: string;
  /** In today's order, best first. */
  lanes: RaceLane[];
  dates: string[];
  raced: number;
  live: boolean;
  /** Shown instead of the day before the start, and once there's a winner. */
  headline?: string;
  /** Shown instead of your place before the start. */
  status?: string;
  view: RaceView;
  /** Today's goal, shown under the track. */
  today: React.ReactNode;
  goal: { done: boolean; day: string; left?: string };
  big?: BigWorkout;
}) {
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const [mode, setMode] = useState(view);
  const [playing, setPlaying] = useState(false);
  /** Season: the day you picked, counting from 1. Null is the latest. */
  const [picked, setPicked] = useState<number | null>(null);
  /** Season: the lane you compare yourself with. Null is whoever is next to you. */
  const [versus, setVersus] = useState<number | null>(null);
  /** The moment the words describe. Null is now. */
  const [shown, setShown] = useState<Moment | null>(null);

  // Everyone keeps the lane they had when the page opened, whatever the standings do next.
  const [ids] = useState(() => racing(everyone).map((l) => l.id));
  const lanes = useMemo(() => ids.flatMap((id) => everyone.find((l) => l.id === id) ?? []), [ids, everyone]);
  const totals = useMemo(() => lanes.map((l) => runningTotals(l.daily)), [lanes]);
  const finals = useMemo(() => totals.map((row) => row[row.length - 1]), [totals]);
  const me = lanes.findIndex((l) => l.me);
  /** How long a day lasts in the replay. A long competition still fits in about 15 seconds. */
  const dayMs = Math.min(780, 14000 / Math.max(1, raced));

  const picture = useRef<Picture>(null);
  const clock = useRef<ReplayClock | null>(null);
  const motion = useRef({
    /** Days into the race, or null for now. */
    at: null as number | null,
    /** Milliseconds of replay so far, and how long the camera stays after it ends. */
    played: 0,
    hold: 0,
    /** On the way to a day you picked. */
    glide: null as { from: number; to: number; done: number } | null,
    /** New points being run in: where everyone was, how far along (0 to 1), and how long it takes. */
    from: [] as number[],
    grown: 1,
    growMs: 1,
    /** What the last frame showed for now, and which moment the words were last given. */
    now: null as number[] | null,
    told: "",
  });

  const wake = useFrames((dt) => {
    const s = motion.current;
    const before = s.at ?? raced;
    let moving = true;
    if (playing && clock.current) {
      s.played += dt;
      s.at = clock.current.at(s.played / clock.current.ms);
      if (s.played >= clock.current.ms) {
        s.at = null;
        s.hold = 700;
        setPlaying(false);
      }
    } else if (s.glide) {
      const g = s.glide;
      g.done = still ? 1 : Math.min(1, g.done + dt / 200);
      s.at = mix(g.from, g.to, 1 - (1 - g.done) ** 3);
      if (g.done === 1) {
        s.at = g.to === raced ? null : g.to;
        s.glide = null;
      }
    } else if (s.hold > 0) s.hold -= dt;
    else moving = false;
    if (s.grown < 1) {
      s.grown = Math.min(1, s.grown + dt / s.growMs);
      moving = true;
    }
    const u = s.grown;
    const eased = u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2;
    s.now = finals.map((v, i) => mix(s.from[i] ?? v, v, eased));
    const t = s.at ?? raced;
    const m = momentAt(totals, t, u < 1 ? s.now : finals);
    const shot: Shot = { ...m, pace: lanes.map((l) => l.daily[m.day] ?? 0), replaying: playing || s.hold > 0, ran: playing ? Math.max(0, t - before) : 0 };
    const settling = picture.current?.draw(shot, dt, still) ?? false;
    // The words change with the day and the order, not 60 times a second.
    const told = s.at === null ? "" : `${m.day} ${m.order}`;
    if (told !== s.told) {
      s.told = told;
      setShown(told ? m : null);
    }
    return moving || settling;
  });

  // Points that came in since you last looked are run in: everyone goes from where they were to where they are.
  useLayoutEffect(() => {
    const s = motion.current;
    const seen = lastSeen(id);
    const start = s.now ?? lanes.map((l, i) => seen[l.id] ?? finals[i] - (live ? (l.daily[raced - 1] ?? 0) : 0));
    s.from = finals.map((v, i) => clamp(start[i], 0, v));
    const gain = Math.max(0, ...finals.map((v, i) => v - s.from[i]));
    s.grown = still || gain < 0.05 ? 1 : 0;
    s.growMs = clamp(900 + 120 * gain, 1200, 2600);
    remember(id, Object.fromEntries(lanes.map((l, i) => [l.id, finals[i]])));
    wake();
  }, [id, lanes, finals, live, raced, still, wake]);

  /** Back to now, without a replay. */
  const rest = () => {
    Object.assign(motion.current, { at: null, hold: 0, glide: null });
    setPlaying(false);
    setPicked(null);
    wake();
  };
  const replay = () => {
    // The track slows down where you pass someone. A line chart has nothing to slow down for.
    const rivals = mode === "track" ? totals.filter((_, i) => i !== Math.max(0, me)) : [];
    clock.current = replayClock(totals[Math.max(0, me)], rivals, dayMs);
    Object.assign(motion.current, { at: 0, played: 0, hold: 0, glide: null, grown: 1 });
    setPicked(null);
    setPlaying(true);
    wake();
  };
  const pick = (day: number) => {
    const to = clamp(day, 1, raced);
    Object.assign(motion.current, { glide: { from: motion.current.at ?? raced, to, done: 0 }, hold: 0, grown: 1 });
    setPlaying(false);
    setPicked(to === raced ? null : to);
    wake();
  };
  const show = (next: RaceView) => {
    if (next === mode) return;
    rest();
    setMode(next);
    startTransition(() => setRaceView(next));
  };
  const compare = useCallback((i: number) => setVersus((v) => (v === i ? null : i)), []);

  const now = useMemo(() => momentAt(totals, raced), [totals, raced]);
  const m = shown ?? now;
  const day = picked ?? (shown ? shown.day + 1 : raced);
  const place = m.order.indexOf(me);
  const next = m.order[place - 1] ?? m.order[1];
  const other = mode === "season" && versus !== null && versus !== me ? versus : next;
  const leader = m.order[0];
  const lead =
    raced === 0
      ? null
      : me < 0
        ? { big: lanes[leader]?.short, small: m.order.length > 1 ? gapLine(m.totals[leader], m.totals[m.order[1]], lanes[m.order[1]].short) : "" }
        : m.totals[me] <= 0
          ? { small: "No points yet" }
          : { big: ordinal(m.places[me]), small: other === undefined ? `${pts(m.totals[me])} points` : gapLine(m.totals[me], m.totals[other], lanes[other].short) };

  const PictureOf = mode === "season" && raced > 0 ? Season : Track;
  return (
    <section className="race" aria-label={title}>
      <div className="race-head">
        <h2 className={shown === null && headline ? "headline" : undefined}>
          {shown === null && headline ? (
            headline
          ) : (
            <>
              Day {day} <span>of {dates.length}</span>
            </>
          )}
        </h2>
        {raced > 0 ? (
          <div className="seg" role="group" aria-label="View">
            {VIEWS.map((v) => (
              <button key={v.key} className={mode === v.key ? "on" : undefined} aria-pressed={mode === v.key} onClick={() => show(v.key)}>
                {v.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <p className="lead-line">
        {lead ? (
          <>
            {lead.big ? <b>{lead.big}</b> : null} <span>{lead.small}</span>
          </>
        ) : (
          <span>{status}</span>
        )}
      </p>
      {mode === "season" && raced > 0 && me >= 0 ? <p className="race-sub">{live || shown ? dayLine(totals, me, day, day === raced && live, dates) : `${pts(now.totals[me])} points in ${raced} days`}</p> : null}

      <PictureOf
        ref={picture}
        lanes={lanes}
        totals={totals}
        me={me}
        dates={dates}
        raced={raced}
        live={live}
        playing={playing}
        wake={wake}
        dayMs={dayMs}
        big={big}
        picked={picked}
        onPick={pick}
        versus={other}
        onCompare={compare}
      >
        {raced > 1 && !still ? (
          <button className="replay" onClick={playing ? rest : replay}>
            {playing ? <i className="stop" /> : <Icon name="player-play" size={16} />}
            {playing ? "Stop" : "Replay"}
          </button>
        ) : null}
      </PictureOf>

      {mode === "season" && raced > 0 ? (
        <DayList lanes={everyone} racing={lanes} day={day} raced={raced} live={live} dates={dates} goal={goal} onPick={pick} />
      ) : (
        <>
          {today}
          <Standings lanes={everyone} racing={lanes} moment={m} started={raced > 0} gained={(live || shown !== null) && m.day > 0} />
        </>
      )}
    </section>
  );
}

/** Your day in words: "3.9 points today, down 1 place since yesterday". */
function dayLine(totals: number[][], me: number, day: number, isToday: boolean, dates: string[]): string {
  const m = momentAt(totals, day);
  const earned = Math.round(m.today[me] * 10) / 10;
  const line = `${pts(earned)} ${earned === 1 ? "point" : "points"} ${isToday ? "today" : `on ${shortDay(dates[day - 1])}`}`;
  const was = day > 1 ? momentAt(totals, day - 1) : null;
  const moved = was && was.totals[me] > 0 ? was.places[me] - m.places[me] : 0;
  if (!moved) return line;
  return `${line}, ${moved > 0 ? "up" : "down"} ${Math.abs(moved)} ${Math.abs(moved) === 1 ? "place" : "places"}`;
}

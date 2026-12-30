import Link from "next/link";
import { pts } from "@/lib/format";
import type { Moment } from "@/lib/race";
import { formatDay, relativeDay } from "@/lib/time";
import GoalMoment from "./GoalMoment";
import Icon, { KindIcon } from "./Icon";
import type { RaceLane } from "./Race";
import Twice from "./Twice";

/** A row that slides to its place in the list. Rows keep one order in the page, so nothing jumps. */
function Row({ lane, row, children }: { lane: RaceLane; row: number; children: React.ReactNode }) {
  return (
    <li className={`${lane.tone}${lane.me ? " is-me" : ""}`} style={{ "--row": row } as React.CSSProperties}>
      {lane.href ? <Link href={lane.href}>{children}</Link> : <div>{children}</div>}
    </li>
  );
}

/** Everyone who has never synced goes last. */
const waitingLanes = (lanes: RaceLane[], racing: RaceLane[]) => lanes.filter((l) => !racing.some((r) => r.id === l.id));

/** Everyone's place and total at one moment of the race. */
export function Standings({ lanes, racing, moment, started, gained }: { lanes: RaceLane[]; racing: RaceLane[]; moment: Moment; started: boolean; gained: boolean }) {
  return (
    <section className="race-list">
      <h3>{started ? "Standings" : "Who's in"}</h3>
      <ol className="slide-rows" style={{ "--rows": lanes.length } as React.CSSProperties}>
        {racing.map((l, i) => {
          const today = Math.round(moment.today[i] * 10) / 10;
          const scored = moment.totals[i] > 0;
          return (
            <Row key={l.id} lane={l} row={moment.order.indexOf(i)}>
              <i className={scored ? "disc" : "disc none"}>{scored ? moment.places[i] : null}</i>
              <span className="name">{l.name}</span>
              <Twice name={l.double} />
              <span className="note">{l.waiting ? "Not synced yet" : gained && today > 0 && scored ? `+${pts(today)}` : null}</span>
              {started ? <b className="points">{l.waiting ? null : moment.totals[i].toFixed(1)}</b> : null}
            </Row>
          );
        })}
        {waitingLanes(lanes, racing).map((l, k) => (
          <Row key={l.id} lane={l} row={racing.length + k}>
            <i className="disc none" />
            <span className="name">{l.name}</span>
            <Twice name={l.double} />
            <span className="note">Not synced yet</span>
          </Row>
        ))}
      </ol>
    </section>
  );
}

/** One day: what everyone did, and what it earned. */
export function DayList({
  lanes,
  racing,
  day,
  raced,
  live,
  dates,
  goal,
  onPick,
}: {
  lanes: RaceLane[];
  racing: RaceLane[];
  /** Counting from 1. */
  day: number;
  raced: number;
  live: boolean;
  dates: string[];
  goal: { done: boolean; day: string; left?: string };
  onPick: (day: number) => void;
}) {
  const isToday = live && day === raced;
  const date = dates[day - 1];
  const ranked = racing.map((l, i) => ({ i, points: l.daily[day - 1] ?? 0 })).sort((a, b) => b.points - a.points);
  const waiting = waitingLanes(lanes, racing);
  return (
    <section className="race-list">
      <div className="day-bar">
        <h3>{live ? relativeDay(date, dates[raced - 1]) : formatDay(date)}</h3>
        {raced > 1 ? (
          <>
            <button aria-label="Previous day" disabled={day <= 1} onClick={() => onPick(day - 1)}>
              <Icon name="chevron-left" size={22} />
            </button>
            <button aria-label="Next day" disabled={day >= raced} onClick={() => onPick(day + 1)}>
              <Icon name="chevron-right" size={22} />
            </button>
          </>
        ) : null}
      </div>
      <ol className="slide-rows tall" style={{ "--rows": racing.length } as React.CSSProperties}>
        {racing.map((l, i) => {
          const points = l.daily[day - 1] ?? 0;
          const deed = l.deeds[day - 1];
          const value = points > 0 ? `+${pts(points)}` : "0";
          return (
            <Row key={l.id} lane={l} row={ranked.findIndex((r) => r.i === i)}>
              {deed?.kind ? (
                <KindIcon kind={deed.kind} />
              ) : (
                <span className="kind-tile" aria-hidden>
                  <Icon name={deed?.text && !l.href ? "users" : "shoe"} size={22} />
                </span>
              )}
              <span className="who">
                <b>
                  <span className="name">{l.name}</span>
                  <Twice name={l.double} />
                </b>
                <span>{(isToday && l.me && goal.left) || deed?.text || (isToday ? "Nothing yet" : "Nothing logged")}</span>
              </span>
              {isToday && l.me ? (
                <GoalMoment done={goal.done} day={goal.day}>
                  <b className="points">{value}</b>
                </GoalMoment>
              ) : (
                <b className="points">{value}</b>
              )}
            </Row>
          );
        })}
      </ol>
      {waiting.length ? <p className="fine race-waiting">Not synced yet: {waiting.map((l) => l.name).join(", ")}.</p> : null}
    </section>
  );
}

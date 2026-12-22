import Link from "next/link";
import { shortDay } from "@/lib/time";

export interface ShowUpRow {
  id: string;
  name: string;
  href: string;
  me: boolean;
  /** Class that sets their colour: their own, or their team's. */
  tone: string;
  /** Points for each of `dates`. */
  points: number[];
  /** Days in the whole competition that reached the goal. */
  counted: number;
  synced: boolean;
}

/** Everyone's days side by side: a tall bar is a day that reached the goal, a short one is some points, a dot is none. */
export default function ShowUpGrid({
  rows,
  dates,
  live,
  goal,
}: {
  rows: ShowUpRow[];
  /** The days so far, so an empty mark always means a day without points. */
  dates: string[];
  /** Whether the last of them is today. */
  live: boolean;
  goal: number;
}) {
  return (
    <section className="card" style={{ "--n": dates.length } as React.CSSProperties}>
      <div className="card-head">
        <h2>Who showed up</h2>
        <span className="fine">Days with {goal}+ points</span>
      </div>
      <ul className="showup">
        {rows.map((r) => (
          <li key={r.id} className={r.tone}>
            <Link href={r.href} aria-label={r.synced ? `${r.name}, ${r.counted} ${r.counted === 1 ? "day" : "days"} with ${goal} or more points` : `${r.name}, not synced yet`}>
              <span className="su-name">{r.me ? "You" : r.name}</span>
              {r.synced ? (
                <span className="su-days" aria-hidden>
                  {dates.map((d, i) => {
                    const v = r.points[i];
                    const level = v >= goal ? "full" : v > 0 ? "some" : "none";
                    return <i key={d} className={level} style={{ "--i": i } as React.CSSProperties} />;
                  })}
                </span>
              ) : (
                <span className="su-wait">Not synced yet</span>
              )}
              <b>{r.synced ? r.counted : "\u2013"}</b>
            </Link>
          </li>
        ))}
      </ul>
      <p className="su-ends" aria-hidden>
        {/* The first few days are too narrow for two labels. */}
        {dates.length < 5 ? null : <span>{shortDay(dates[0])}</span>}
        {live ? <b>Today</b> : <span>{shortDay(dates[dates.length - 1])}</span>}
      </p>
      <p className="fine su-key">
        <i className="full" /> {goal}+ points <i className="some" /> some <i className="none" /> none
      </p>
    </section>
  );
}

import Link from "next/link";
import type { Board } from "@/lib/board";
import { doubleLine, gapLine, ordinal } from "@/lib/format";
import { chartDates, dateRange, rival } from "@/lib/race";
import { ACTIVE_DAY_POINTS } from "@/lib/scoring";
import { teamClass } from "@/lib/teams";
import { formatDay } from "@/lib/time";
import { personTone } from "@/lib/tones";
import Avatar from "./Avatar";
import CountUp from "./CountUp";
import DayChart from "./DayChart";
import Footprints from "./Footprints";

/** One person's points, place and every day so far. Your page and everyone else's use the same card. */
export default function PlayerCard({ board: b, id, viewerId, workouts }: { board: Board; id: string; viewerId: string; workouts: number }) {
  const p = b.people.find((x) => x.id === id)!;
  const me = id === viewerId;
  const team = b.competition.teamsOn ? b.teams.find((t) => t.id === p.teamId) : undefined;
  const { startDate, endDate, name } = b.competition;
  const days = b.days.get(id);
  const dates = chartDates(startDate, endDate, b.today);
  const showed = dateRange(startDate, endDate).filter((d) => (days?.get(d)?.total ?? 0) >= ACTIVE_DAY_POINTS).length;

  // You're measured against the next person up, or the runner-up when you lead. Others are measured against you.
  const other = me ? rival(b.people, id) : b.people.find((x) => x.id === viewerId);
  const gap = other && p.total > 0 ? gapLine(p.total, other.total, me ? other.short : "you") : "";

  return (
    <section className={`card player-card ${team && !me ? teamClass(team.color) : personTone(p.index, me)}`}>
      <div className="pc-head">
        <Avatar name={p.name} index={p.index} me={me} large />
        <div>
          <h1>{p.name}</h1>
          <p className="race-sub">{team ? team.name : name}</p>
          {p.double ? <p className="race-sub">{doubleLine(p.double)}</p> : null}
        </div>
      </div>
      {p.double ? <Footprints /> : null}
      {b.phase === "upcoming" ? (
        <p className="race-sub">
          {name} starts {formatDay(startDate)}.
        </p>
      ) : !p.synced ? (
        <p className="race-sub">
          {me ? (
            <>
              Nothing has synced yet. <Link href="/sync">Connect your phone</Link> and your points show up here.
            </>
          ) : (
            "Not synced yet. Points show up here after the first sync."
          )}
        </p>
      ) : (
        <>
          <div>
            <div className="pc-score">
              <p>
                <b>
                  <CountUp value={p.total} />
                </b>{" "}
                {p.total === 1 ? "point" : "points"}
              </p>
              {p.total > 0 ? (
                <p>
                  <b>{ordinal(p.rankTotal)}</b> of {b.people.length}
                </p>
              ) : null}
            </div>
            {gap ? <p className="race-sub">{gap[0].toUpperCase() + gap.slice(1)}</p> : null}
          </div>
          <DayChart dates={dates} points={dates.map((d) => days?.get(d)?.total ?? 0)} steps={dates.map((d) => days?.get(d)?.steps ?? 0)} today={b.today} goal={ACTIVE_DAY_POINTS} />
          <dl className="pc-stats">
            <div>
              <dt>Days with {ACTIVE_DAY_POINTS}+ points</dt>
              <dd>{showed}</dd>
            </div>
            <div>
              <dt>Streak</dt>
              <dd>
                {p.streak} <span>{p.streak === 1 ? "day" : "days"}</span>
              </dd>
            </div>
            <div>
              <dt>Workouts</dt>
              <dd>{workouts}</dd>
            </div>
          </dl>
        </>
      )}
    </section>
  );
}

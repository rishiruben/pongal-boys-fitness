import Link from "next/link";
import type { PersonRow } from "@/lib/board";
import type { TeamStanding } from "@/lib/teams";
import { teamClass } from "@/lib/teams";
import { ordinal, pts } from "@/lib/format";
import Avatar from "./Avatar";
import Icon from "./Icon";
import CountUp from "./CountUp";

type Team = TeamStanding<PersonRow>;

/** Dark card at the top of the Board: each team runs along a lane to its total. */
export function TeamRace({ teams, status }: { teams: Team[]; status: string }) {
  const lead = teams[0]?.total ?? 0;
  // The leader sits near the end of the track; everyone else is in proportion.
  const scale = lead > 0 ? lead * 1.085 : 1;
  const hottest = [...teams].sort((a, b) => b.today - a.today)[0];
  return (
    <section className="card race-card">
      <div className="card-head">
        <h2>Team race</h2>
        <span className="race-sub">{status}</span>
      </div>
      {teams.map((t, i) => {
        const x = Math.max(0, Math.min(100, (t.total / scale) * 100));
        return (
          <div key={t.id} className={`lane ${teamClass(t.color)}`}>
            <div className="lane-head">
              <span className="lane-name">
                <span className="team-dot" />
                <span>{t.name}</span>
                {t.rank > 1 && t.behind > 0 ? <span className="lane-gap">{pts(t.behind)} behind</span> : null}
              </span>
              <b className="lane-total">
                <CountUp value={t.total} />
              </b>
            </div>
            <div className="track" role="img" aria-label={`${t.name}, ${ordinal(t.rank)}, ${pts(t.total)} points`}>
              <span className="trail" style={{ width: `${x}%`, "--i": i } as React.CSSProperties} />
              <span className="runner" style={{ left: `${x}%`, "--i": i } as React.CSSProperties}>
                {t.rank === 1 && t.total > 0 ? <Icon name="crown" size={16} /> : t.rank}
              </span>
            </div>
          </div>
        );
      })}
      {hottest && hottest.today > 0 && teams.length > 1 ? (
        <p className="race-note">
          {hottest.name} scored the most today, {pts(hottest.today)} points.
        </p>
      ) : null}
    </section>
  );
}

/** One column per team with its players, best first. Two teams fill the width; more scroll sideways. */
export function TeamColumns({ teams, meId }: { teams: Team[]; meId: string }) {
  const fit = teams.length <= 2;
  return (
    <>
      <div className="section-head">
        <h2>Top players</h2>
        {fit ? null : <span className="fine">Swipe for every team</span>}
      </div>
      <div
        className={fit ? "team-cols fit" : "team-cols"}
        style={{ "--n": teams.length } as React.CSSProperties}
        tabIndex={fit ? undefined : 0}
        aria-label="Top players by team"
      >
        {teams.map((t, i) => {
          const top = Math.max(1, t.members[0]?.total ?? 0);
          return (
            <section key={t.id} className={`team-col ${teamClass(t.color)}`} style={{ "--i": i } as React.CSSProperties} aria-label={t.name}>
              <div className="team-col-head">
                <span className="team-col-name">
                  <span className="team-dot" />
                  <span>{t.name}</span>
                </span>
                <span className="team-col-total">
                  <span>
                    <CountUp value={t.total} />
                  </span>
                  <span className={t.rank === 1 && t.total > 0 ? "rank-chip lead" : "rank-chip"}>
                    {t.rank === 1 && t.total > 0 ? <Icon name="crown" size={14} /> : null}
                    {ordinal(t.rank)}
                  </span>
                </span>
              </div>
              {t.members.length ? (
                <ol className="team-col-rows">
                  {t.members.map((m, j) => {
                    const me = m.id === meId;
                    return (
                      <li key={m.id}>
                        <Link href={me ? "/me" : `/people/${m.id}`} className={me ? "prow me" : "prow"}>
                          <span className="rank">{j + 1}</span>
                          <Avatar name={m.name} me={me} />
                          <span className="who">
                            <span className="name">
                              {m.name}
                              {me ? <span className="you"> you</span> : null}
                            </span>
                            <span className="pline">
                              <span className="meter" aria-hidden>
                                <span style={{ width: `${(m.total / top) * 100}%` }} />
                              </span>
                              <b>{pts(m.total)}</b>
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="fine">Nobody on this team yet.</p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

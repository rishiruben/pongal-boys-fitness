import Link from "next/link";
import type { PersonRow } from "@/lib/board";
import type { TeamStanding } from "@/lib/teams";
import { teamClass } from "@/lib/teams";
import { pts } from "@/lib/format";
import Avatar from "./Avatar";
import Twice from "./Twice";

/**
 * One column per team with its players, best first. Every bar is on the same scale, so players
 * compare across teams. Two teams fill the width; more scroll sideways.
 */
export default function TeamColumns({ teams, meId, started }: { teams: TeamStanding<PersonRow>[]; meId: string; started: boolean }) {
  const fit = teams.length <= 2;
  const top = Math.max(1, ...teams.flatMap((t) => t.members.map((m) => m.total)));
  return (
    <>
      <div className="section-head">
        <h2>Players</h2>
        {fit ? null : <span className="fine">Swipe for every team</span>}
      </div>
      <div
        className={fit ? "team-cols fit" : "team-cols"}
        style={{ "--n": teams.length } as React.CSSProperties}
        tabIndex={fit ? undefined : 0}
        aria-label="Players by team"
      >
        {teams.map((t, i) => (
          <section key={t.id} className={`team-col ${teamClass(t.color)}`} style={{ "--i": i } as React.CSSProperties} aria-label={t.name}>
            <h3 className="team-col-name">
              <span className="team-dot" />
              <span>{t.name}</span>
            </h3>
            {t.members.length ? (
              <ol className="team-col-rows">
                {t.members.map((m, j) => {
                  const me = m.id === meId;
                  return (
                    <li key={m.id}>
                      <Link href={me ? "/me" : `/people/${m.id}`} className={me ? "prow me" : "prow"}>
                        <Avatar name={m.name} index={m.index} me={me} />
                        <span className="who">
                          <span className="pline">
                            <span className="name">{me ? "You" : m.short}</span>
                            <Twice name={m.double} />
                            {started ? <b>{pts(m.total)}</b> : null}
                          </span>
                          <span className="meter" aria-hidden>
                            <span style={{ width: `${(m.total / top) * 100}%`, "--i": j } as React.CSSProperties} />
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
        ))}
      </div>
    </>
  );
}

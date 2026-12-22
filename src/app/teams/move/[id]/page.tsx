import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { loadBoard } from "@/lib/board";
import { teamClass } from "@/lib/teams";
import { pts } from "@/lib/format";
import Avatar from "@/components/Avatar";
import { canManage, currentMembership } from "@/lib/competitions";
import { moveMember } from "../../../team-actions";

/** Organiser moves one person to another team. Their points move with them. */
export default async function MovePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentUser();
  if (!me) redirect("/");
  const cur = await currentMembership(me);
  if (!cur || !(await canManage(cur.competition, me.id))) redirect("/");
  const b = await loadBoard({ competition: cur.competition, viewerTz: me.timezone, feedLimit: 0 });
  const p = b.people.find((x) => x.id === id);
  if (!p) notFound();
  const current = b.teams.find((t) => t.id === p.teamId);

  return (
    <>
      <header className="page-head with-avatar">
        <Avatar name={p.name} index={p.index} large />
        <div>
          <Link href="/teams" className="link-btn">
            Back to teams
          </Link>
          <h1>Move {p.name}</h1>
          <p className="sub">
            {current ? `On ${current.name}` : "Not on a team"} · {pts(p.total)} points
          </p>
        </div>
      </header>

      <form action={moveMember}>
        <input type="hidden" name="competitionId" value={cur.competition.id} />
        <input type="hidden" name="userId" value={p.id} />
        <div className="team-opt-list">
          {b.teams.map((t) => {
            const here = t.id === p.teamId;
            return (
              <label key={t.id} className={`team-opt ${teamClass(t.color)}`} style={here ? { opacity: 0.55, cursor: "default" } : undefined}>
                <input type="radio" name="teamId" value={t.id} disabled={here} required />
                <span className="team-opt-head">
                  <span className="team-dot" style={{ width: 14, height: 14 }} />
                  <span className="team-opt-name">
                    <strong>{t.name}</strong>
                    <span className="fine">
                      {here ? "Current team" : `${t.members.length} ${t.members.length === 1 ? "person" : "people"} · ${pts(t.total)} points`}
                    </span>
                  </span>
                  {here ? null : <span className="radio-mark" aria-hidden />}
                </span>
              </label>
            );
          })}
          {p.teamId ? (
            <label className="team-opt tc-slate">
              <input type="radio" name="teamId" value="" required />
              <span className="team-opt-head">
                <span className="team-dot" style={{ width: 14, height: 14, background: "transparent", boxShadow: "inset 0 0 0 2px var(--bar)" }} />
                <span className="team-opt-name">
                  <strong>No team</strong>
                  <span className="fine">Their points stop counting for a team</span>
                </span>
                <span className="radio-mark" aria-hidden />
              </span>
            </label>
          ) : null}
        </div>
        <p className="banner" style={{ background: "var(--sunk)", color: "var(--ink-2)" }}>
          {p.name}&apos;s {pts(p.total)} points move too, and both team totals update straight away.
        </p>
        <button className="btn primary big">Move {p.name}</button>
      </form>
    </>
  );
}

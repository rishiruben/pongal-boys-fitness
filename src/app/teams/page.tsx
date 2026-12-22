import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { loadBoard, type PersonRow } from "@/lib/board";
import { nextFreeColor, teamClass, TEAM_COLORS } from "@/lib/teams";
import { pts } from "@/lib/format";
import Avatar from "@/components/Avatar";
import { NewTeamForm } from "@/components/TeamForms";
import { canManage, currentMembership } from "@/lib/competitions";

export default async function TeamsPage() {
  const me = await currentUser();
  if (!me) redirect("/");
  const cur = await currentMembership(me);
  if (!cur || !(await canManage(cur.competition, me.id))) redirect("/");
  const comp = cur.competition;
  const b = await loadBoard({ competition: comp, viewerTz: me.timezone, feedLimit: 0 });

  const teams = b.teams;
  const unassigned = b.people.filter((p) => !p.teamId).sort((a, c) => c.total - a.total);
  const used = teams.map((t) => t.color);
  const full = teams.length >= TEAM_COLORS.length;

  const row = (p: PersonRow) => (
    <li key={p.id} className="member-row">
      <Avatar name={p.name} index={p.index} me={p.id === me.id} />
      <span className="who">
        <span className="name">
          {p.name}
          {p.id === me.id ? <span className="you"> (you)</span> : null}
        </span>
        <span className="meta">{pts(p.total)} points</span>
      </span>
      <Link href={`/teams/move/${p.id}`} className="btn small" aria-label={`Move ${p.name}`}>
        {p.teamId ? "Move" : "Add"}
      </Link>
    </li>
  );

  return (
    <>
      <header className="page-head">
        <h1>Teams</h1>
        <p className="sub">
          {comp.name} · {b.people.length} {b.people.length === 1 ? "person" : "people"} · {teams.length} {teams.length === 1 ? "team" : "teams"}
        </p>
      </header>

      {comp.teamsOn ? null : (
        <section className="card row-card">
          <div>
            <h2>Teams are off</h2>
            <p className="sub">This competition is everyone for themselves. Turn teams on to use them.</p>
          </div>
          <Link href={`/compete/${comp.id}/edit`} className="btn small">
            Turn on
          </Link>
        </section>
      )}

      {teams.map((t) => (
        <section key={t.id} className={`card ${teamClass(t.color)}`}>
          <div className="card-head">
            <span className="team-title">
              <span className="team-dot" />
              <span>
                <h2>{t.name}</h2>
                <span className="fine">
                  {t.members.length} {t.members.length === 1 ? "person" : "people"} · {pts(t.total)} points
                </span>
              </span>
            </span>
            <Link href={`/teams/${t.id}`} className="btn small">
              Edit
            </Link>
          </div>
          {t.members.length ? <ul className="member-rows">{t.members.map(row)}</ul> : <p className="fine">Nobody yet. Move people here, or they can pick this team themselves.</p>}
        </section>
      ))}

      {unassigned.length && teams.length ? (
        <section className="card dashed">
          <h2>Not on a team</h2>
          <p className="fine">Their points don&apos;t count for any team yet. They&apos;ll be asked to pick one on the Board.</p>
          <ul className="member-rows">{unassigned.map(row)}</ul>
        </section>
      ) : null}

      {full || !comp.teamsOn ? null : (
        <section className="card">
          <h2>{teams.length ? "Add a team" : "Make the first team"}</h2>
          {teams.length ? null : <p className="sub">Make two or more teams. Then everyone picks one, and the Board becomes a team race.</p>}
          <NewTeamForm competitionId={comp.id} taken={used} suggested={nextFreeColor(used)} />
        </section>
      )}

      <p className="fine center">Only you can change teams. Moving someone takes their points with them.</p>
    </>
  );
}

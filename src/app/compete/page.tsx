import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { loadBoard } from "@/lib/board";
import { canManage, currentMembership, ensureFirstCompetition, myMemberships } from "@/lib/competitions";
import { dayInfo, rangeLabel } from "@/lib/competition-core";
import { teamClass } from "@/lib/teams";
import { ordinal } from "@/lib/format";
import { formatDay, localDate } from "@/lib/time";
import Avatar from "@/components/Avatar";
import Icon from "@/components/Icon";
import { JoinCodeForm } from "@/components/CompeteForms";
import { openCompetition } from "../compete-actions";

export default async function CompetePage() {
  const me = await currentUser();
  if (!me) redirect("/");
  await ensureFirstCompetition();
  const [list, cur] = await Promise.all([myMemberships(me.id), currentMembership(me)]);
  const today = localDate(new Date(), me.timezone);
  const boards = await Promise.all(list.map((m) => loadBoard({ competition: m.competition, viewerTz: me.timezone, feedLimit: 0 })));
  const manage = await Promise.all(list.map((m) => canManage(m.competition, me.id)));

  const rows = list.map((m, i) => {
    const b = boards[i];
    const c = m.competition;
    const info = dayInfo(c, today);
    const mine = b.people.find((p) => p.id === me.id);
    const team = c.teamsOn ? b.teams.find((t) => t.id === m.teamId) : undefined;
    const done = info.phase === "finished";
    let standing = "";
    if (info.phase === "upcoming") standing = `${b.people.length} ${b.people.length === 1 ? "person" : "people"} so far`;
    else if (team && b.teams.length > 1) standing = done ? `Your team came ${ordinal(team.rank)}` : `${ordinal(team.rank)} of ${b.teams.length} teams`;
    else if (mine) standing = done ? `You came ${ordinal(mine.rankTotal)} of ${b.people.length}` : `You're ${ordinal(mine.rankTotal)} of ${b.people.length}`;
    const status = info.phase === "live" ? `Day ${info.dayNumber} of ${info.totalDays}` : info.phase === "upcoming" ? `Starts ${formatDay(c.startDate)}` : "Finished";
    return { m, c, b, info, team, standing, status, done, manage: manage[i], current: cur?.competition.id === c.id };
  });
  const active = rows
    .filter((r) => !r.done)
    .sort((x, y) => (x.info.phase === y.info.phase ? y.c.startDate.localeCompare(x.c.startDate) : x.info.phase === "live" ? -1 : 1));
  const finished = rows.filter((r) => r.done).sort((x, y) => y.c.endDate.localeCompare(x.c.endDate));

  const card = (r: (typeof rows)[number]) => (
    <div key={r.c.id} className="comp-item">
      <form action={openCompetition.bind(null, r.c.id)}>
        <button className={`card comp-card${r.done ? " done" : ""}`} aria-label={`Show ${r.c.name} on the Board`}>
          <span className="comp-top">
            <span className="comp-name">{r.c.name}</span>
            <Icon name="chevron-right" size={18} className="chev" />
          </span>
          <span className="sub">
            {rangeLabel(r.c)} · {r.status}
          </span>
          {r.info.phase === "live" ? (
            <span className="progress" aria-hidden>
              <span style={{ width: `${(r.info.dayNumber / r.info.totalDays) * 100}%` }} />
            </span>
          ) : null}
          <span className="comp-foot">
            <span className="comp-standing">
              {r.team ? (
                <span className={`team-chip ${teamClass(r.team.color)}`}>
                  <span className="team-dot" />
                  {r.team.name}
                </span>
              ) : null}
              <span className="fine">{r.standing}</span>
            </span>
            <span className="stack-avatars" aria-hidden>
              {r.b.people.slice(0, 4).map((p) => (
                <Avatar key={p.id} name={p.name} me={p.id === me.id} small />
              ))}
            </span>
          </span>
        </button>
      </form>
      {r.current || r.manage ? (
        <div className="comp-meta">
          {r.current ? <span className="fine">On your Board</span> : <span />}
          {r.manage && !r.done ? (
            <span className="comp-links">
              <span className="fine">Code {r.c.code}</span>
              <Link href={`/compete/${r.c.id}/edit`} className="link-btn">
                Manage
              </Link>
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="reveal">
      <header className="page-head">
        <h1>Competitions</h1>
      </header>

      {active.length ? (
        <>
          <h2 className="section-label">Active</h2>
          {active.map(card)}
        </>
      ) : null}

      <section className="card">
        <h2>Have a code?</h2>
        <p className="sub" style={{ marginTop: 2 }}>
          Ask whoever started the competition for its 4-digit code.
        </p>
        <JoinCodeForm />
      </section>

      <Link href="/compete/new" className="card comp-start">
        <span className="kind-tile" aria-hidden>
          <Icon name="plus" size={22} />
        </span>
        <span className="comp-start-text">
          <strong>Start a competition</strong>
          <span className="sub">A month or your own dates. You get a code to share.</span>
        </span>
        <Icon name="chevron-right" size={18} className="chev" />
      </Link>

      {finished.length ? (
        <>
          <h2 className="section-label">Finished</h2>
          {finished.map(card)}
        </>
      ) : null}
    </div>
  );
}

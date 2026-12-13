import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { loadBoard, personActivities } from "@/lib/board";
import { getKind } from "@/lib/activities";
import { teamClass } from "@/lib/teams";
import { listNames, ordinal, pts, workoutLine } from "@/lib/format";
import { addDays, formatDay, timeAgo } from "@/lib/time";
import Avatar from "@/components/Avatar";
import CountUp from "@/components/CountUp";
import { currentMembership } from "@/lib/competitions";
import Icon, { KindIcon } from "@/components/Icon";
import { toggleCheer } from "../../actions";

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Someone else's page, opened from the leaderboard. Your own page is /me. */
export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentUser();
  if (!me) redirect("/");
  if (id === me.id) redirect("/me");

  const cur = await currentMembership(me);
  if (!cur) redirect("/compete");
  const b = await loadBoard({ competition: cur.competition, viewerTz: me.timezone, feedLimit: 0 });
  const p = b.people.find((x) => x.id === id);
  if (!p) notFound();
  const team = b.teams.find((t) => t.id === p.teamId) ?? null;
  const teamRank = team ? team.members.findIndex((m) => m.id === id) + 1 : 0;
  const { startDate, endDate } = b.competition;

  const scored = await personActivities(id, 200);
  const counted = scored.filter((s) => !s.duplicateOf && s.points > 0);
  const inChallenge = counted.filter((s) => s.activity.localDate >= startDate && s.activity.localDate <= endDate);

  // Where their points came from: each sport, plus steps.
  const byKind = new Map<string, number>();
  for (const s of inChallenge) {
    const key = getKind(s.activity.type).key;
    byKind.set(key, round1((byKind.get(key) ?? 0) + s.points));
  }
  const days = b.days.get(id);
  let stepPts = 0;
  for (const d of days?.values() ?? []) if (d.date >= startDate && d.date <= endDate) stepPts += d.stepPoints;
  const sources = [
    ...[...byKind].map(([key, value]) => ({ key, label: getKind(key).label, value })),
    ...(stepPts > 0 ? [{ key: "steps", label: "Steps", value: round1(stepPts) }] : []),
  ]
    .sort((x, y) => y.value - x.value)
    .slice(0, 5);
  const topSource = Math.max(1, sources[0]?.value ?? 0);

  const recent = counted.slice(0, 5);
  const cheers = recent.length
    ? await prisma.cheer.findMany({ where: { activityId: { in: recent.map((s) => s.activity.id) } }, include: { fromUser: { select: { id: true, name: true } } } })
    : [];
  const maxDay = Math.max(1, ...p.weekDays);

  return (
    <div className={team ? `reveal ${teamClass(team.color)}` : "reveal"}>
      <Link href="/" className="link-btn" style={{ display: "inline-flex", alignItems: "center", gap: 2, textDecoration: "none" }}>
        <Icon name="chevron-left" size={18} />
        Board
      </Link>

      <header className="page-head with-avatar">
        <Avatar name={p.name} large />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 6, minWidth: 0 }}>
          <h1>{p.name}</h1>
          {team ? (
            <span className="team-chip">
              <span className="team-dot" />
              {team.name}
            </span>
          ) : null}
          <p className="fine">
            {team ? `${ordinal(teamRank)} on the team · ` : ""}
            {ordinal(p.rankTotal)} of {b.people.length} overall
          </p>
        </div>
      </header>

      <ul className="stat-tiles raised">
        <li>
          <span className="stat-val">
            <CountUp value={p.total} />
          </span>
          <span className="stat-label">points</span>
        </li>
        <li>
          <span className="stat-val" style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <Icon name="flame" size={16} className="ok-icon" />
            <CountUp value={p.streak} kind="int" duration={900} />
          </span>
          <span className="stat-label">{p.streak === 1 ? "day streak" : "days streak"}</span>
        </li>
        <li>
          <span className="stat-val">
            <CountUp value={inChallenge.length} kind="int" duration={900} />
          </span>
          <span className="stat-label">{inChallenge.length === 1 ? "workout" : "workouts"}</span>
        </li>
      </ul>

      <section className="card">
        <div className="card-head">
          <h2>This week</h2>
          <span className="sub">{pts(p.week)} points</span>
        </div>
        <div className="week-chart">
          {p.weekDays.map((v, i) => {
            const date = addDays(b.weekStart, i);
            const future = date > b.today;
            return (
              <div key={i} className={`wk${date === b.today ? " today" : ""}${future ? " future" : ""}`}>
                <span className="wk-val">{v > 0 ? pts(v) : ""}</span>
                <span className="wk-bar">
                  <span style={{ height: `${future ? 0 : Math.max(v > 0 ? 6 : 2, (v / maxDay) * 100)}%`, "--i": i } as React.CSSProperties} />
                </span>
                <span className="wk-day">{DAY_LETTERS[i]}</span>
              </div>
            );
          })}
        </div>
      </section>

      {sources.length ? (
        <section className="card">
          <h2>Points by activity</h2>
          <ul className="act-rows">
            {sources.map((s) => (
              <li key={s.key} className="act-row">
                {s.key === "steps" ? (
                  <span className="kind-tile sm" aria-hidden>
                    <Icon name="shoe" size={16} />
                  </span>
                ) : (
                  <KindIcon kind={s.key} small />
                )}
                <span>{s.label}</span>
                <span className="act-bar" aria-hidden>
                  <span style={{ width: `${(s.value / topSource) * 100}%` }} />
                </span>
                <b>{pts(s.value)}</b>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="card">
        <h2>Recent workouts</h2>
        {recent.length === 0 ? (
          <p className="empty">No workouts yet.</p>
        ) : (
          <ul className="feed">
            {recent.map((s) => {
              const a = s.activity;
              const kind = getKind(a.type);
              const label = a.title && a.title !== kind.label ? a.title : kind.label;
              const mine = cheers.filter((c) => c.activityId === a.id);
              const cheered = mine.some((c) => c.fromUserId === me.id);
              const when = a.localDate === b.today ? (a.source === "manual" ? "Today" : timeAgo(a.startTime)) : formatDay(a.localDate);
              return (
                <li key={a.id}>
                  <KindIcon kind={kind.key} />
                  <div className="feed-body">
                    <p className="feed-title">
                      <strong>{label}</strong>
                      <span className="when">{when}</span>
                    </p>
                    <p>{workoutLine(kind.label, a.distanceM, a.durationSec)}</p>
                    {mine.length ? <p className="cheers">Cheered by {listNames(mine.map((c) => (c.fromUserId === me.id ? "you" : c.fromUser.name)))}</p> : null}
                  </div>
                  <div className="feed-side">
                    <span className="pts">+{pts(s.points)}</span>
                    <form action={toggleCheer.bind(null, a.id)}>
                      <button className={`cheer${cheered ? " on" : ""}`} aria-pressed={cheered}>
                        {cheered ? "Cheered" : "Cheer"}
                      </button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

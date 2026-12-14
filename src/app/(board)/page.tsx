import Link from "next/link";
import { headers } from "next/headers";
import { currentUser } from "@/lib/session";
import { loadBoard } from "@/lib/board";
import { getSettings } from "@/lib/settings";
import { publicBaseUrl } from "@/lib/strava";
import { toggleCheer } from "../actions";
import Leaderboard from "@/components/Leaderboard";
import AutoRefresh from "@/components/AutoRefresh";
import PasteLink from "@/components/PasteLink";
import ShareButton from "@/components/ShareButton";
import Avatar from "@/components/Avatar";
import Icon, { KindIcon } from "@/components/Icon";
import Ring from "@/components/Ring";
import Art from "@/components/Art";
import { TeamColumns, TeamRace } from "@/components/TeamBoard";
import CountUp from "@/components/CountUp";
import { canManage, currentMembership } from "@/lib/competitions";
import { listNames, ordinal, pts, steps, workoutLine } from "@/lib/format";
import { STEPS_DAILY_CAP, STEPS_PER_POINT } from "@/lib/activities";
import { ACTIVE_DAY_POINTS } from "@/lib/scoring";
import { daysBetween, formatDay, timeAgo } from "@/lib/time";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const me = await currentUser();
  if (!me) return <SignedOut invalid={sp.signin === "invalid"} />;

  const cur = await currentMembership(me);
  if (!cur) return <NoCompetition name={me.name} />;
  const b = await loadBoard({ competition: cur.competition, viewerTz: me.timezone, feedLimit: 15 });
  const mine = b.people.find((p) => p.id === me.id)!;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const comp = b.competition;
  const inviteUrl = `${publicBaseUrl(origin)}/join/${b.settings.joinCode}?c=${comp.code}`;
  const notSynced = mine.sources.filter((s) => s !== "manual").length === 0;
  const stepPts = Math.min(mine.todaySteps / STEPS_PER_POINT, STEPS_DAILY_CAP);
  const daysLeft = daysBetween(b.today, comp.endDate);
  const hasTeams = comp.teamsOn && b.teams.length > 0;
  const isAdmin = await canManage(comp, me.id);
  const raceStatus =
    b.phase === "upcoming"
      ? `Starts ${formatDay(comp.startDate)}`
      : b.phase === "finished"
        ? "Final standings"
        : daysLeft === 0
          ? "Last day"
          : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} to go`;

  const byWeek = [...b.people].sort((x, y) => y.week - x.week);
  const myIndex = byWeek.findIndex((p) => p.id === me.id);
  const ahead = myIndex > 0 ? byWeek[myIndex - 1] : null;
  const behind = myIndex === 0 && byWeek.length > 1 ? byWeek[1] : null;
  let race = "";
  if (mine.week > 0 && ahead) race = `You're ${ordinal(mine.rankWeek)} this week, ${pts(ahead.week - mine.week)} points behind ${ahead.name}.`;
  else if (mine.week > 0 && behind) race = `You lead this week by ${pts(mine.week - behind.week)} points.`;
  else if (mine.week > 0) race = `You have ${pts(mine.week)} points this week.`;

  return (
    <div className="reveal">
      <AutoRefresh seconds={60} />
      <header className="top">
        <Link href="/compete" className="switcher" aria-label={`${comp.name}. See all competitions`}>
          <h1>{comp.name}</h1>
          <Icon name="chevron-down" size={22} />
        </Link>
        <p className="sub">
          {b.phase === "live"
            ? `Day ${b.dayNumber} of ${b.totalDays}${daysLeft === 0 ? ", the last day" : ""}`
            : b.phase === "upcoming"
              ? `Starts ${formatDay(comp.startDate)}`
              : `Finished ${formatDay(comp.endDate)}`}
        </p>
        {b.phase === "live" ? (
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={b.totalDays} aria-valuenow={b.dayNumber} aria-label="Competition progress">
            <span style={{ width: `${(b.dayNumber / b.totalDays) * 100}%` }} />
          </div>
        ) : null}
      </header>

      {notSynced ? (
        <Link href="/sync" className="card nudge">
          <span>
            <strong>Connect your phone</strong>
            <span className="sub">Steps and workouts then count without typing anything.</span>
          </span>
          <span className="btn primary small">Set up</span>
        </Link>
      ) : null}

      {hasTeams && !mine.teamId ? (
        <Link href="/team" className="card nudge">
          <span>
            <strong>Pick your team</strong>
            <span className="sub">Your points count for the team you join.</span>
          </span>
          <span className="btn primary small">Pick</span>
        </Link>
      ) : null}

      {comp.teamsOn && !hasTeams && isAdmin ? (
        <Link href="/teams" className="card nudge">
          <span>
            <strong>Split into teams</strong>
            <span className="sub">Name teams, pick colours, and the Board becomes a team race.</span>
          </span>
          <span className="btn primary small">Set up</span>
        </Link>
      ) : null}

      {hasTeams ? (
        <>
          <TeamRace teams={b.teams} status={raceStatus} />
          <TeamColumns teams={b.teams} meId={me.id} />
        </>
      ) : null}

      <section className="card today">
        <div className="today-main">
          <Ring value={mine.today} max={ACTIVE_DAY_POINTS} size={124} stroke={8} label={`${pts(mine.today)} of ${ACTIVE_DAY_POINTS} points today`}>
            <span className="ring-num">
              <CountUp value={mine.today} />
            </span>
            <span className="ring-unit">{mine.today === 1 ? "point" : "points"}</span>
          </Ring>
          <div className="today-side">
            <p className="today-label">Today</p>
            <p className="today-goal">
              {mine.today >= ACTIVE_DAY_POINTS ? "Streak day done." : `${pts(ACTIVE_DAY_POINTS - mine.today)} more ${ACTIVE_DAY_POINTS - mine.today === 1 ? "point" : "points"} for a streak day.`}
            </p>
            {race ? <p className="race">{race}</p> : null}
          </div>
        </div>
        <ul className="stat-tiles">
          <li>
            <span className="stat-icon">
              <Icon name="shoe" size={18} />
            </span>
            <span className="stat-val">
              <CountUp value={mine.todaySteps} kind="int" />
            </span>
            <span className="stat-label">steps</span>
            <span className="mini-bar" aria-hidden>
              <span style={{ width: `${(stepPts / STEPS_DAILY_CAP) * 100}%` }} />
            </span>
          </li>
          <li>
            <span className="stat-icon">
              <Icon name="target" size={18} />
            </span>
            <span className="stat-val">{stepPts >= STEPS_DAILY_CAP ? "Maxed" : steps(STEPS_PER_POINT - (mine.todaySteps % STEPS_PER_POINT))}</span>
            <span className="stat-label">{stepPts >= STEPS_DAILY_CAP ? "step points" : "steps to next point"}</span>
          </li>
          <li>
            <span className="stat-icon">
              <Icon name="flame" size={18} />
            </span>
            <span className="stat-val">
              <CountUp value={mine.streak} kind="int" duration={900} />
            </span>
            <span className="stat-label">{mine.streak === 1 ? "day streak" : "days streak"}</span>
          </li>
        </ul>
      </section>

      {hasTeams ? null : (
        <Leaderboard
          meId={me.id}
          rows={b.people.map((p) => ({
            id: p.id,
            name: p.name,
            week: p.week,
            total: p.total,
            today: p.today,
            streak: p.streak,
            rankWeek: p.rankWeek,
            rankTotal: p.rankTotal,
            synced: Boolean(p.lastSyncAt) || p.sources.length > 0,
          }))}
        />
      )}

      <section className="card">
        <h2>Latest workouts</h2>
        {b.feed.length === 0 ? (
          <div className="empty-state">
            <Icon name="activity" size={28} />
            <p className="empty">No workouts yet. Synced and hand-added workouts show up here.</p>
          </div>
        ) : (
          <ul className="feed">
            {b.feed.map((f) => {
              const cheered = f.cheers.some((c) => c.fromUserId === me.id);
              const own = f.userId === me.id;
              const label = f.title && f.title !== f.kindLabel ? f.title : f.kindLabel;
              const when = f.localDate === b.today ? (f.source === "manual" ? "Today" : timeAgo(f.startTime)) : formatDay(f.localDate);
              return (
                <li key={f.id}>
                  <span className="feed-lead">
                    <KindIcon kind={f.kindKey} />
                    <Avatar name={f.userName} me={own} small />
                  </span>
                  <div className="feed-body">
                    <p className="feed-title">
                      <strong>{own ? "You" : f.userName}</strong>
                      <span className="when">{when}</span>
                    </p>
                    <p>{workoutLine(label, f.distanceM, f.durationSec)}</p>
                    {f.cheers.length ? <p className="cheers">Cheered by {listNames(f.cheers.map((c) => (c.fromUserId === me.id ? "you" : c.name)))}</p> : null}
                  </div>
                  <div className="feed-side">
                    <span className="pts">+{pts(f.points)}</span>
                    {own ? null : (
                      <form action={toggleCheer.bind(null, f.id)}>
                        <button className={`cheer${cheered ? " on" : ""}`} aria-pressed={cheered}>
                          {cheered ? "Cheered" : "Cheer"}
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card row-card">
        <div>
          <h2>Invite friends</h2>
          <p className="sub">The link adds them to {comp.name}. Already in the app? Code {comp.code}.</p>
        </div>
        <ShareButton url={inviteUrl} text={`Join ${comp.name} on Pongal Fit. The code is ${comp.code}.`} label="Share link" />
      </section>
    </div>
  );
}

/** Signed in but in no competition yet (new to the app, or every competition was left). */
function NoCompetition({ name }: { name: string }) {
  return (
    <div className="reveal">
      <header className="top">
        <h1>Hi {name}</h1>
        <p className="sub">You&apos;re not in a competition yet.</p>
      </header>
      <Art name="hero" />
      <section className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h2>Join or start one</h2>
        <p className="sub">Got a 4-digit code from a friend? Join their competition. Or start your own for a month or any dates.</p>
        <Link href="/compete" className="btn primary big">
          Join with a code
        </Link>
        <Link href="/compete/new" className="btn big">
          Start a competition
        </Link>
      </section>
    </div>
  );
}

async function SignedOut({ invalid }: { invalid: boolean }) {
  const s = await getSettings();
  return (
    <section className="welcome">
      <Art name="hero" />
      <h1>{s.name}</h1>
      {s.tagline ? <p className="lead">{s.tagline}</p> : null}
      {invalid ? <p className="form-error">That sign-in link didn&apos;t work. Ask the organiser to send yours again.</p> : null}
      <div className="card">
        <p>To join, open the invite link from the group chat.</p>
        <p>Already joined? Paste your sign-in link. You&apos;ll find it on the Me tab on any device where you&apos;re signed in.</p>
        <PasteLink />
      </div>
    </section>
  );
}

import Link from "next/link";
import { currentUser } from "@/lib/session";
import { loadBoard } from "@/lib/board";
import { getSettings } from "@/lib/settings";
import { publicBaseUrl } from "@/lib/strava";
import { toggleCheer } from "./actions";
import Leaderboard from "@/components/Leaderboard";
import AutoRefresh from "@/components/AutoRefresh";
import PasteLink from "@/components/PasteLink";
import ShareButton from "@/components/ShareButton";
import { duration, km, pts, SOURCE_LABEL, steps } from "@/lib/format";
import { STEPS_DAILY_CAP, STEPS_PER_POINT } from "@/lib/activities";
import { daysBetween, formatDay, timeAgo } from "@/lib/time";
import { headers } from "next/headers";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const me = await currentUser();
  if (!me) return <SignedOut invalid={sp.signin === "invalid"} />;

  const b = await loadBoard({ viewerTz: me.timezone, feedLimit: 15 });
  const mine = b.people.find((p) => p.id === me.id)!;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const inviteUrl = `${publicBaseUrl(origin)}/join/${b.settings.joinCode}`;
  const todayIndex = daysBetween(b.weekStart, b.today);
  const notSynced = mine.sources.filter((s) => s !== "manual").length === 0;
  const stepsToNext = STEPS_PER_POINT - (mine.todaySteps % STEPS_PER_POINT);
  const stepPtsToday = Math.min(mine.todaySteps / STEPS_PER_POINT, STEPS_DAILY_CAP);
  const daysLeft = daysBetween(b.today, b.settings.endDate);

  return (
    <>
      <AutoRefresh seconds={60} />
      <header className="hero">
        <h1>{b.settings.name}</h1>
        {b.phase === "live" ? (
          <>
            <p className="hero-sub">
              Day {b.dayNumber} of {b.totalDays} · {daysLeft === 0 ? "last day!" : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} to go`}
            </p>
            <div className="progress" aria-label={`Day ${b.dayNumber} of ${b.totalDays}`}>
              <span style={{ width: `${(b.dayNumber / b.totalDays) * 100}%` }} />
            </div>
          </>
        ) : b.phase === "upcoming" ? (
          <p className="hero-sub">Starts {formatDay(b.settings.startDate)}. Set up sync now, and everything from that day on counts.</p>
        ) : (
          <p className="hero-sub">Finished on {formatDay(b.settings.endDate)}. Final standings below.</p>
        )}
      </header>

      {notSynced ? (
        <Link href="/sync" className="card nudge">
          <strong>Connect your phone or Strava</strong>
          <span>Your workouts and steps then count by themselves. It takes about 2 minutes.</span>
          <span className="btn primary">Set up sync</span>
        </Link>
      ) : null}

      <section className="card me-today">
        <div className="stat big">
          <span className="num">{pts(mine.today)}</span>
          <span className="lbl">points today</span>
        </div>
        <div className="stat">
          <span className="num">{steps(mine.todaySteps)}</span>
          <span className="lbl">steps{stepPtsToday < STEPS_DAILY_CAP && mine.todaySteps > 0 ? ` · ${steps(stepsToNext)} to next pt` : ""}</span>
        </div>
        <div className="stat">
          <span className="num">{mine.streak > 0 ? `🔥 ${mine.streak}` : "0"}</span>
          <span className="lbl">day streak</span>
        </div>
        <div className="stat">
          <span className="num">#{mine.rankWeek}</span>
          <span className="lbl">this week</span>
        </div>
      </section>

      <Leaderboard
        meId={me.id}
        todayIndex={todayIndex}
        rows={b.people.map((p) => ({
          id: p.id,
          name: p.name,
          emoji: p.emoji,
          week: p.week,
          total: p.total,
          today: p.today,
          streak: p.streak,
          weekDays: p.weekDays,
          rankWeek: p.rankWeek,
          rankTotal: p.rankTotal,
          synced: Boolean(p.lastSyncAt) || p.sources.length > 0,
        }))}
      />

      <section className="card">
        <h2>Latest workouts</h2>
        {b.feed.length === 0 ? (
          <p className="empty">No workouts yet. The first one synced shows up here.</p>
        ) : (
          <ul className="feed">
            {b.feed.map((f) => {
              const cheered = f.cheers.some((c) => c.fromUserId === me.id);
              const own = f.userId === me.id;
              const dist = km(f.distanceM);
              return (
                <li key={f.id}>
                  <span className="avatar" aria-hidden>
                    {f.emoji}
                  </span>
                  <div className="feed-body">
                    <p>
                      <strong>{f.userName}</strong> · {f.kindEmoji} {f.title && f.title !== f.kindLabel ? f.title : f.kindLabel}
                    </p>
                    <p className="sub">
                      {[dist, duration(f.durationSec), f.localDate === b.today ? (f.source === "manual" ? "today" : timeAgo(f.startTime)) : formatDay(f.localDate), SOURCE_LABEL[f.source]].filter(Boolean).join(" · ")}
                    </p>
                    {f.cheers.length ? <p className="cheers">👏 {f.cheers.map((c) => c.name).join(", ")}</p> : null}
                  </div>
                  <div className="feed-side">
                    <span className="pts">+{pts(f.points)}</span>
                    {own ? null : (
                      <form action={toggleCheer.bind(null, f.id)}>
                        <button className={`cheer${cheered ? " on" : ""}`} aria-pressed={cheered} aria-label={cheered ? "Remove cheer" : `Cheer ${f.userName}`}>
                          👏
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

      <section className="card invite">
        <h2>Bring a friend</h2>
        <p>Anyone with this link can join the group.</p>
        <ShareButton url={inviteUrl} text={`Join ${b.settings.name}!`} />
      </section>
    </>
  );
}

async function SignedOut({ invalid }: { invalid: boolean }) {
  const s = await getSettings();
  return (
    <section className="welcome">
      <div className="welcome-badge" aria-hidden>
        🏆
      </div>
      <h1>{s.name}</h1>
      <p className="lead">{s.tagline}</p>
      {invalid ? <p className="form-error">That sign-in link didn&apos;t work. Ask the organiser to resend yours.</p> : null}
      <div className="card">
        <p>
          <strong>New here?</strong> Open the invite link from the group chat to join.
        </p>
        <p>
          <strong>Already joined?</strong> Open your personal sign-in link, or paste it below. It&apos;s on the Me tab wherever you joined, and the organiser can resend it.
        </p>
        <PasteLink />
      </div>
    </section>
  );
}

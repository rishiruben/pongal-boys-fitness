import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { loadBoard, personActivities } from "@/lib/board";
import { getKind, pickerKinds } from "@/lib/activities";
import { duration, km, ordinal, pts, SOURCE_LABEL } from "@/lib/format";
import { ACTIVE_DAY_POINTS } from "@/lib/scoring";
import { addDays, formatDay, localDate } from "@/lib/time";
import { publicBaseUrl } from "@/lib/strava";
import { AddWorkoutForm, MealForm, ProfileForm, StepsForm } from "@/components/forms";
import CopyButton from "@/components/CopyButton";
import CountUp from "@/components/CountUp";
import Avatar from "@/components/Avatar";
import Icon, { KindIcon } from "@/components/Icon";
import { getMode, MODES } from "@/lib/appearance";
import { getSettings } from "@/lib/settings";
import { currentMembership } from "@/lib/competitions";
import { deleteActivity, setMode, signOut } from "../actions";

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

export default async function MePage() {
  const me = await currentUser();
  if (!me) redirect("/");
  const cur = await currentMembership(me);
  const [b, acts, settings] = await Promise.all([
    cur ? loadBoard({ competition: cur.competition, viewerTz: me.timezone, feedLimit: 0 }) : Promise.resolve(null),
    personActivities(me.id, 40),
    getSettings(),
  ]);
  const mine = b?.people.find((p) => p.id === me.id) ?? null;
  const today = localDate(new Date(), me.timezone);
  const days = b?.days.get(me.id);
  const max = Math.max(1, ...(mine?.weekDays ?? [0]));
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const signInUrl = `${publicBaseUrl(origin)}/u/${me.loginToken}`;
  const meals = settings.foodEnabled
    ? await prisma.meal.findMany({ where: { userId: me.id, localDate: { gte: addDays(today, -1) } }, orderBy: { createdAt: "desc" } })
    : [];
  const isAdmin = settings.adminUserId === me.id;
  const mode = await getMode();
  const kinds = pickerKinds().map(({ key, label, mode }) => ({ key, label, mode }));

  return (
    <div className="reveal">
      <header className="page-head with-avatar">
        <Avatar name={me.name} me large />
        <div>
          <h1>{me.name}</h1>
          {b && mine ? (
            <p className="sub">
              <CountUp value={mine.total} /> points in {b.competition.name}, {ordinal(mine.rankTotal)} of {b.people.length}
            </p>
          ) : (
            <p className="sub">Not in a competition yet</p>
          )}
        </div>
      </header>

      {b && mine ? (
      <section className="card">
        <div className="card-head">
          <h2>This week</h2>
          <span className="sub">{pts(mine.week)} points</span>
        </div>
        <div className="week-chart">
          {mine.weekDays.map((v, i) => {
            const date = addDays(b.weekStart, i);
            const d = days?.get(date);
            const future = date > today;
            return (
              <div key={i} className={`wk${date === today ? " today" : ""}${future ? " future" : ""}`}>
                <span className="wk-val">{v > 0 ? pts(v) : ""}</span>
                <span className="wk-bar">
                  <span style={{ height: `${future ? 0 : Math.max(v > 0 ? 6 : 2, (v / max) * 100)}%`, "--i": i } as React.CSSProperties} />
                </span>
                <span className="wk-day">{DAY_LETTERS[i]}</span>
                <span className="wk-steps">{d?.steps ? `${Math.round(d.steps / 100) / 10}k` : ""}</span>
              </div>
            );
          })}
        </div>
        <p className="sub streak-line">
          <Icon name="flame" size={16} />
          {mine.streak > 0 ? `${mine.streak}-day streak. A day with ${ACTIVE_DAY_POINTS} or more points keeps it going.` : `A day with ${ACTIVE_DAY_POINTS} or more points starts a streak.`}</p>
      </section>
      ) : (
        <section className="card row-card">
          <div>
            <h2>Join a competition</h2>
            <p className="sub">Your workouts and steps count once you&apos;re in one.</p>
          </div>
          <Link href="/compete" className="btn primary small">
            Compete
          </Link>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Your workouts</h2>
          <a className="btn small" href="#add">
            Add by hand
          </a>
        </div>
        {acts.length === 0 ? (
          <p className="empty">Nothing yet. Workouts appear here after your phone or Strava syncs.</p>
        ) : (
          <ul className="feed mine">
            {acts.map((s) => {
              const a = s.activity;
              const kind = getKind(a.type);
              const label = a.title && a.title !== kind.label ? a.title : kind.label;
              const note = s.duplicateOf
                ? "Counted once. The same workout also came from another app."
                : s.capped
                  ? `Capped at ${kind.cap} points, from ${pts(s.rawPoints)}.`
                  : s.points === 0
                    ? "Under 2 minutes, so no points."
                    : b && a.localDate < b.competition.startDate
                      ? `Before ${b.competition.name} started, so it doesn't count there.`
                      : null;
              return (
                <li key={a.id} className={s.duplicateOf ? "dup" : undefined}>
                  <KindIcon kind={kind.key} />
                  <div className="feed-body">
                    <p className="feed-title">
                      <strong>{label}</strong>
                    </p>
                    <p className="sub">
                      {km(a.distanceM) ? `${km(a.distanceM)} in ` : ""}
                      {duration(a.durationSec)} on {formatDay(a.localDate)}, {a.source === "manual" ? "added by hand" : `from ${SOURCE_LABEL[a.source] ?? a.source}`}
                    </p>
                    {note ? <p className="note">{note}</p> : null}
                  </div>
                  <div className="feed-side">
                    <span className="pts">{s.duplicateOf ? "0" : `+${pts(s.points)}`}</span>
                    {a.source === "manual" ? (
                      <form action={deleteActivity.bind(null, a.id)}>
                        <button className="link-btn danger">Delete</button>
                      </form>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {settings.foodEnabled ? (
        <section className="card">
          <h2>Food journal</h2>
          <MealForm />
          {meals.length ? (
            <ul className="meals">
              {meals.map((m) => (
                <li key={m.id}>
                  <span className="sub">{m.localDate === today ? "Today" : "Yesterday"}</span> {m.text}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <section className="card" id="add">
        <details>
          <summary>
            <h2>Add a workout</h2>
          </summary>
          <p className="sub">For anything your phone or watch didn&apos;t record.</p>
          <AddWorkoutForm kinds={kinds} today={today} />
        </details>
      </section>

      <section className="card">
        <details>
          <summary>
            <h2>Enter steps</h2>
          </summary>
          <p className="sub">Only needed when your phone isn&apos;t syncing. The highest count from any one source counts for the day.</p>
          <StepsForm today={today} />
        </details>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Appearance</h2>
          <div className="seg" role="group" aria-label="Appearance">
            {MODES.map((m) => (
              <form key={m.key} action={setMode.bind(null, m.key)}>
                <button className={mode === m.key ? "on" : undefined} aria-pressed={mode === m.key}>
                  {m.label}
                </button>
              </form>
            ))}
          </div>
        </div>
        <p className="fine">Auto matches your phone. This changes only this device.</p>
      </section>

      <section className="card">
        <details>
          <summary>
            <h2>Profile</h2>
          </summary>
          <ProfileForm name={me.name} timezone={me.timezone} />
        </details>
      </section>

      <section className="card">
        <details>
          <summary>
            <h2>Sign in on another device</h2>
          </summary>
          <p className="sub">Open this link on the other device. It signs in as you, so keep it private.</p>
          <div className="link-box">
            <code>{signInUrl.replace(/^https?:\/\//, "")}</code>
            <CopyButton text={signInUrl} label="Copy" className="btn small" />
          </div>
          <p className="fine">
            On iPhone, the home-screen app signs in separately from Safari. If it shows the sign-in page, paste this link there.
          </p>
        </details>
      </section>

      <div className="footer-actions">
        {isAdmin ? (
          <>
            <Link href="/teams" className="btn">
              Teams
            </Link>
            <Link href="/settings" className="btn">
              Challenge settings
            </Link>
          </>
        ) : null}
        <form action={signOut}>
          <button className="btn ghost">Sign out</button>
        </form>
      </div>
    </div>
  );
}

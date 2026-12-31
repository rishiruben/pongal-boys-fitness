import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { loadBoard, personActivities } from "@/lib/board";
import { DAY_LIMIT, getKind, pickerKinds, type ActivityKind } from "@/lib/activities";
import { earned, listNames, noBreak, pts, SOURCE_LABEL, workoutAmount } from "@/lib/format";
import { foldDuplicates, isCounted, MIN_SESSION_SEC, type ScoredActivity } from "@/lib/scoring";
import { addDays, localDate, relativeDay } from "@/lib/time";
import { publicBaseUrl } from "@/lib/strava";
import { AddWorkoutForm, MealForm, ProfileForm, StepsForm } from "@/components/forms";
import CopyButton from "@/components/CopyButton";
import ActivityBars from "@/components/ActivityBars";
import Avatar from "@/components/Avatar";
import { KindIcon } from "@/components/Icon";
import PlayerCard from "@/components/PlayerCard";
import { getMode, MODES } from "@/lib/appearance";
import { getSettings } from "@/lib/settings";
import { currentMembership } from "@/lib/competitions";
import { deleteActivity, signOut } from "../actions";
import { ModePicker } from "@/components/QuickToggles";

/** Why a workout earned less than you'd expect, or nothing. */
function whyLess(s: ScoredActivity, kind: ActivityKind, simple: boolean, double: boolean): string {
  if (s.inSteps) return "That day's steps earn more, so this counts there.";
  if (s.capped) return simple ? `A day stops at ${DAY_LIMIT} points.` : `Capped at ${kind.cap} points, from ${pts(s.rawPoints)}${double ? ", then doubled" : ""}.`;
  if (s.points > 0) return "";
  return s.activity.durationSec < MIN_SESSION_SEC ? "Under 2 minutes, so no points." : "The distance is too short for points.";
}

export default async function MePage() {
  const me = await currentUser();
  if (!me) redirect("/");
  const cur = await currentMembership(me);
  const [b, scored, settings] = await Promise.all([
    cur ? loadBoard({ competition: cur.competition, viewerTz: me.timezone, feedLimit: 0 }) : Promise.resolve(null),
    personActivities(me.id, 1000, cur?.competition),
    getSettings(),
  ]);
  const mine = b?.people.find((p) => p.id === me.id) ?? null;
  const today = localDate(new Date(), me.timezone);
  const counted = scored.filter((s) => b && isCounted(s) && s.activity.localDate >= b.competition.startDate && s.activity.localDate <= b.competition.endDate);
  const acts = foldDuplicates(scored).slice(0, 40);
  // Workouts outside the competition are listed apart, without points, so the list matches the score.
  const when = (date: string) => (!b ? 0 : date < b.competition.startDate ? -1 : date > b.competition.endDate ? 1 : 0);
  const groups = [
    { key: 1, title: "After the end, so not counted" },
    { key: 0, title: null },
    { key: -1, title: "Before the start, so not counted" },
  ]
    .map((g) => ({ ...g, acts: acts.filter((s) => when(s.activity.localDate) === g.key) }))
    .filter((g) => g.acts.length);
  const cheers = acts.length
    ? await prisma.cheer.findMany({ where: { activityId: { in: acts.map((s) => s.activity.id) } }, select: { activityId: true, fromUser: { select: { name: true } } }, orderBy: { createdAt: "asc" } })
    : [];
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
      {b && mine ? (
        <PlayerCard board={b} id={me.id} viewerId={me.id} workouts={counted.length} />
      ) : (
        <>
          <header className="page-head with-avatar">
            <Avatar name={me.name} me large />
            <h1>{me.name}</h1>
          </header>
          <section className="card row-card">
            <div>
              <h2>Join a competition</h2>
              <p className="sub">Your workouts and steps count once you&apos;re in one.</p>
            </div>
            <Link href="/" className="btn primary small">
              Join
            </Link>
          </section>
        </>
      )}

      {b ? <ActivityBars tone="pc-me" counted={counted} days={b.days.get(me.id)} from={b.competition.startDate} to={b.competition.endDate} /> : null}

      <section className="card">
        <details className="in-head">
          <summary>
            <h2>Your workouts</h2>
            <span className="btn small">
              <span className="if-closed">Add by hand</span>
              <span className="if-open">Close</span>
            </span>
          </summary>
          <p className="sub">For anything your phone or watch didn&apos;t record.</p>
          <AddWorkoutForm kinds={kinds} today={today} />
        </details>
        {acts.length === 0 ? (
          <p className="empty">Nothing yet. Workouts appear here after your phone or Strava syncs.</p>
        ) : (
          groups.map((g) => (
            <div key={g.key} className="feed-group">
              {g.title ? <h3 className="feed-day">{g.title}</h3> : null}
              <ul className="feed mine">
                {g.acts.map((s) => {
                  const a = s.activity;
                  const kind = getKind(a.type);
                  const fans = cheers.filter((c) => c.activityId === a.id).map((c) => c.fromUser.name);
                  const label = a.title && a.title !== kind.label ? a.title : kind.label;
                  const from = SOURCE_LABEL[a.source] ?? a.source;
                  const others = [...new Set(s.copies)].filter((c) => c !== a.source).map((c) => SOURCE_LABEL[c] ?? c);
                  const note = g.title ? "" : whyLess(s, kind, b?.rules === "simple", Boolean(mine?.double));
                  return (
                    <li key={a.id}>
                      <KindIcon kind={kind.key} />
                      <div className="feed-body">
                        <p className="feed-title">
                          <strong>{label}</strong>
                          <span className="when">{relativeDay(a.localDate, today)}</span>
                        </p>
                        <p className="sub">
                          {workoutAmount(kind, a.distanceM, a.durationSec)}
                          {a.source === "manual" ? `, ${noBreak("added by hand")}` : ` ${noBreak(`from ${from}`)}`}
                          {s.copies.length ? `${others.length ? ` and ${listNames(others.map(noBreak))}` : " twice"}, ${noBreak("counted once")}` : null}
                        </p>
                        {fans.length ? <p className="cheers">Cheered by {listNames(fans)}</p> : null}
                        {note ? <p className="note">{note}</p> : null}
                      </div>
                      <div className="feed-side">
                        {g.title ? null : <span className={s.inSteps ? "pts soft" : "pts"}>{earned(s)}</span>}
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
            </div>
          ))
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
          <ModePicker mode={mode} modes={MODES.map((m) => ({ key: m.key, label: m.label }))} />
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
            The iPhone home-screen app and the Android app sign in separately from the browser. If either one shows the sign-in page, paste this link there.
          </p>
        </details>
      </section>

      <div className="footer-actions">
        {isAdmin ? (
          <>
            <Link href="/teams" className="btn">
              {b?.teams.length ? "Teams" : "Set up teams"}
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

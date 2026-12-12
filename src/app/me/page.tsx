import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { loadBoard, personActivities } from "@/lib/board";
import { getKind, pickerKinds } from "@/lib/activities";
import { duration, km, pts, SOURCE_LABEL, steps } from "@/lib/format";
import { addDays, formatDay, localDate } from "@/lib/time";
import { publicBaseUrl } from "@/lib/strava";
import { AddWorkoutForm, MealForm, ProfileForm, StepsForm } from "@/components/forms";
import CopyButton from "@/components/CopyButton";
import { deleteActivity, signOut } from "../actions";

const DAY_LETTERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function MePage() {
  const me = await currentUser();
  if (!me) redirect("/");
  const [b, acts] = await Promise.all([loadBoard({ viewerTz: me.timezone, feedLimit: 0 }), personActivities(me.id, 40)]);
  const mine = b.people.find((p) => p.id === me.id)!;
  const today = localDate(new Date(), me.timezone);
  const days = b.days.get(me.id);
  const max = Math.max(1, ...mine.weekDays);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const signInUrl = `${publicBaseUrl(origin)}/u/${me.loginToken}`;
  const meals = b.settings.foodEnabled
    ? await prisma.meal.findMany({ where: { userId: me.id, localDate: { gte: addDays(today, -1) } }, orderBy: { createdAt: "desc" } })
    : [];
  const isAdmin = b.settings.adminUserId === me.id;
  const kinds = pickerKinds().map(({ key, label, emoji, mode }) => ({ key, label, emoji, mode }));

  return (
    <>
      <header className="page-head with-avatar">
        <span className="avatar big" aria-hidden>
          {me.emoji}
        </span>
        <div>
          <h1>{me.name}</h1>
          <p className="sub">
            {pts(mine.total)} points overall · #{mine.rankTotal} of {b.people.length}
          </p>
        </div>
      </header>

      <section className="card">
        <h2>This week</h2>
        <div className="week-chart">
          {mine.weekDays.map((v, i) => {
            const date = addDays(b.weekStart, i);
            const d = days?.get(date);
            return (
              <div key={i} className={`wk${date === today ? " today" : ""}${date > today ? " future" : ""}`}>
                <span className="wk-val">{v > 0 ? pts(v) : ""}</span>
                <span className="wk-bar">
                  <span style={{ height: `${Math.max(v > 0 ? 6 : 2, (v / max) * 100)}%` }} />
                </span>
                <span className="wk-day">{DAY_LETTERS[i]}</span>
                <span className="wk-steps">{d?.steps ? `${Math.round(d.steps / 100) / 10}k` : ""}</span>
              </div>
            );
          })}
        </div>
        <p className="sub center">
          {pts(mine.week)} points this week · {mine.streak > 0 ? `🔥 ${mine.streak}-day streak` : "no streak yet"}
        </p>
      </section>

      <section className="card">
        <h2>Your workouts</h2>
        {acts.length === 0 ? (
          <p className="empty">
            Nothing yet. Workouts appear here once your phone or Strava syncs, or <a href="#add">add one by hand</a>.
          </p>
        ) : (
          <ul className="feed mine">
            {acts.map((s) => {
              const a = s.activity;
              const kind = getKind(a.type);
              const dist = km(a.distanceM);
              return (
                <li key={a.id} className={s.duplicateOf ? "dup" : undefined}>
                  <span className="feed-emoji" aria-hidden>
                    {kind.emoji}
                  </span>
                  <div className="feed-body">
                    <p>
                      <strong>{a.title && a.title !== kind.label ? a.title : kind.label}</strong>
                    </p>
                    <p className="sub">{[formatDay(a.localDate), dist, duration(a.durationSec), SOURCE_LABEL[a.source] ?? a.source].filter(Boolean).join(" · ")}</p>
                    {s.duplicateOf ? <p className="note">Counted once: the same workout came from another app.</p> : null}
                    {s.capped ? <p className="note">Capped at {kind.cap} points (would have been {pts(s.rawPoints)}).</p> : null}
                    {!s.duplicateOf && s.points === 0 ? <p className="note">Under 2 minutes, so no points.</p> : null}
                    {a.localDate < b.settings.startDate ? <p className="note">Before the challenge started, so it isn&apos;t in the totals.</p> : null}
                  </div>
                  <div className="feed-side">
                    <span className="pts">{s.duplicateOf ? "0" : `+${pts(s.points)}`}</span>
                    {a.source === "manual" ? (
                      <form action={deleteActivity.bind(null, a.id)}>
                        <button className="link-btn" aria-label="Delete this workout">
                          Delete
                        </button>
                      </form>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {b.settings.foodEnabled ? (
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
            <h2>Add a workout by hand</h2>
          </summary>
          <p className="sub">For anything your watch or phone didn&apos;t record.</p>
          <AddWorkoutForm kinds={kinds} today={today} />
        </details>
      </section>

      <section className="card">
        <details>
          <summary>
            <h2>Enter steps by hand</h2>
          </summary>
          <p className="sub">Only needed if your phone isn&apos;t syncing. The highest number from any one source counts for the day.</p>
          <StepsForm today={today} />
        </details>
      </section>

      <section className="card">
        <details>
          <summary>
            <h2>Profile</h2>
          </summary>
          <ProfileForm name={me.name} emoji={me.emoji} timezone={me.timezone} />
        </details>
      </section>

      <section className="card">
        <h2>Open on another device</h2>
        <p className="sub">This link signs you in anywhere. Keep it to yourself.</p>
        <p className="fine">
          Tip: add Pongal Fit to your home screen (Safari: Share → Add to Home Screen; Chrome: ⋮ → Add to Home screen). If it asks you to sign in there, paste this link.
        </p>
        <div className="link-box">
          <code>{signInUrl.replace(/^https?:\/\//, "")}</code>
          <CopyButton text={signInUrl} label="Copy" />
        </div>
      </section>

      <div className="footer-actions">
        {isAdmin ? (
          <Link href="/settings" className="btn">
            Challenge settings
          </Link>
        ) : null}
        <form action={signOut}>
          <button className="btn ghost">Sign out</button>
        </form>
      </div>
    </>
  );
}

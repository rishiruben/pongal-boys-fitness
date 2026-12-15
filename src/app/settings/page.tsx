import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { publicBaseUrl, stravaConfigured } from "@/lib/strava";
import { ChallengeForm, StravaAppForm } from "@/components/forms";
import CopyButton from "@/components/CopyButton";
import Avatar from "@/components/Avatar";
import { timeAgo } from "@/lib/time";
import { THEMES } from "@/lib/themes";
import { setTheme } from "../actions";

export default async function SettingsPage() {
  const me = await currentUser();
  const s = await getSettings();
  if (!me || me.id !== s.adminUserId) redirect("/");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const base = publicBaseUrl(origin);
  const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" }, include: { syncEvents: { where: { ok: true }, orderBy: { createdAt: "desc" }, take: 1 } } });
  const invite = `${base}/join/${s.joinCode}`;
  const host = new URL(base).host.replace(/:\d+$/, "");
  const stravaOn = await stravaConfigured();
  const teamCount = await prisma.team.count();
  return (
    <>
      <header className="page-head">
        <h1>Challenge settings</h1>
      </header>
      <section className="card">
        <h2>Invite link</h2>
        <div className="link-box">
          <code>{invite.replace(/^https?:\/\//, "")}</code>
          <CopyButton text={invite} />
        </div>
      </section>
      <section className="card row-card">
        <div>
          <h2>Teams</h2>
          <p className="sub">{teamCount ? `${teamCount} ${teamCount === 1 ? "team" : "teams"}. Rename, recolour and move people.` : "Split everyone into teams for a team race."}</p>
        </div>
        <Link href="/teams" className="btn small">
          {teamCount ? "Manage" : "Set up"}
        </Link>
      </section>
      <section className="card">
        <h2>Colour</h2>
        <p className="sub">Everyone in the group sees this colour.</p>
        <div className="swatches">
          {THEMES.map((t) => (
            <form key={t.key} action={setTheme.bind(null, t.key)}>
              <button className={`swatch${s.theme === t.key ? " on" : ""}`} aria-pressed={s.theme === t.key}>
                <span className="swatch-dot" style={{ background: t.swatch }} />
                {t.label}
              </button>
            </form>
          ))}
        </div>
      </section>
      <section className="card">
        <ChallengeForm
          name={s.name}
          tagline={s.tagline}
          timezone={s.timezone}
          foodEnabled={s.foodEnabled}
          iosShortcutUrl={s.iosShortcutUrl}
        />
      </section>
      <section className="card">
        <h2>Members ({users.length})</h2>
        <p className="sub">Copy someone&apos;s sign-in link to send it again if they lose it.</p>
        <ul className="members-list">
          {users.map((u) => (
            <li key={u.id}>
              <Avatar name={u.name} />
              <span className="who">
                <span className="name">{u.name}</span>
                <span className="meta">
                  {u.syncEvents[0] ? `Synced ${timeAgo(u.syncEvents[0].createdAt)}` : u.stravaRefreshToken ? "Strava connected" : "Never synced"}
                </span>
              </span>
              <CopyButton text={`${base}/u/${u.loginToken}`} label="Copy link" className="btn small" />
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <details open={!stravaOn}>
          <summary>
            <h2>Strava</h2>
            <span className={`pill${stravaOn ? " ok" : ""}`}>{stravaOn ? "Ready" : "Not set up"}</span>
          </summary>
          <ol className="steps">
            <li>
              Open{" "}
              <a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer">
                strava.com/settings/api ↗
              </a>{" "}
              and create an app. Any name and website work; set the category to <em>Other</em>.
            </li>
            <li>
              Set <em>Authorization Callback Domain</em> to <code>{host}</code>.
            </li>
            <li>
              On the same page, tap <em>Upgrade</em> to raise the athlete limit from 1 to 10. It&apos;s instant, with no review.
            </li>
            <li>Copy the Client ID and Client Secret into the boxes below.</li>
          </ol>
          {host.includes("localhost") || !base.startsWith("https://") ? (
            <p className="banner warn">This server has no public https address yet, so Strava can&apos;t send workouts here. Phone sync still works on your home network.</p>
          ) : null}
          <StravaAppForm configured={stravaOn} />
          <p className="fine">Creating a Strava API app needs a Strava subscription. Up to 10 people can connect; beyond that Strava reviews the app (7–10 business days). Everyone else still gets workouts through phone sync, because Strava and most watches also save workouts to Apple Health and Health Connect.</p>
        </details>
      </section>

      <section className="card">
        <details open={!s.iosShortcutUrl}>
          <summary>
            <h2>Shared iPhone Shortcut</h2>
            <span className={`pill${s.iosShortcutUrl ? " ok" : ""}`}>{s.iosShortcutUrl ? "Shared" : "Not yet"}</span>
          </summary>
          <p className="sub">Build it once on your iPhone. Everyone else then installs it with one tap instead of building their own.</p>
          <ol className="steps">
            <li>
              Open <em>Shortcuts</em> → <em>+</em>. Name it <em>Show Up Sync</em>.
            </li>
            <li>
              Add <em>Find Health Samples</em>: Type <em>Steps</em>, Start Date <em>is today</em>, Group By <em>Day</em>.
            </li>
            <li>
              Add <em>Get Contents of URL</em>. Paste your own sync link from the Sync tab. Under <em>Show More</em>: Method <em>POST</em>, Request Body <em>JSON</em>, add a <em>Number</em> field named <code>steps</code> set to <em>Health Samples</em>.
            </li>
            <li>Run it once and tap <em>Allow</em>. Your steps appear on the board within seconds.</li>
            <li>
              Tap <em>ⓘ</em> → <em>Setup</em> → <em>Add Question</em>, pick the URL in <em>Get Contents of URL</em>, and ask “Paste your sync link from the Show Up app”.
            </li>
            <li>
              Tap <em>Share</em> → <em>Copy iCloud Link</em> and paste it into <em>iPhone Shortcut link</em> above. The Sync page then shows everyone a one-tap install.
            </li>
          </ol>
        </details>
      </section>

      <p className="fine center">Public address {base}</p>
    </>
  );
}

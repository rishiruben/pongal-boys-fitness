import { redirect } from "next/navigation";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { publicBaseUrl, stravaConfigured } from "@/lib/strava";
import { SOURCE_LABEL } from "@/lib/format";
import { timeAgo } from "@/lib/time";
import CopyButton from "@/components/CopyButton";
import AutoRefresh from "@/components/AutoRefresh";
import Icon from "@/components/Icon";
import Art from "@/components/Art";
import { disconnectStrava, rotateSyncLink } from "../actions";

const STRAVA_MSG: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Strava is connected. New workouts will appear within a minute of uploading." },
  cancelled: { ok: false, text: "Strava wasn't connected. Tap Connect Strava to try again." },
  "need-activity-scope": { ok: false, text: "Strava needs the “View data about your activities” box ticked. Tap Connect Strava and leave it ticked." },
  capacity: { ok: false, text: "Strava says this app has reached its athlete limit. Tell the organiser; use phone sync for now." },
  failed: { ok: false, text: "Strava connection failed. Try again in a minute." },
  "not-configured": { ok: false, text: "Strava isn't set up on this server yet. Use phone sync below." },
};

export default async function SyncPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const me = await currentUser();
  if (!me) redirect("/");
  const s = await getSettings();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const base = publicBaseUrl(origin);
  const syncUrl = `${base}/api/ingest/${me.syncToken}`;
  const ua = h.get("user-agent") ?? "";
  const platform: "ios" | "android" | "other" = /iPhone|iPad|iPod/i.test(ua) ? "ios" : /Android/i.test(ua) ? "android" : "other";
  const events = await prisma.syncEvent.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" }, take: 6 });
  const lastBySource = await prisma.syncEvent.groupBy({ by: ["source"], where: { userId: me.id, ok: true }, _max: { createdAt: true } });
  const stravaOn = Boolean(me.stravaRefreshToken);
  const msg = sp.strava ? STRAVA_MSG[sp.strava] : null;
  const live = lastBySource.filter((l) => l.source !== "manual");
  const stravaReady = await stravaConfigured();
  const isAdmin = me.id === s.adminUserId;
  const lastOk = events.find((e) => e.ok);

  const shortcutSteps = s.iosShortcutUrl ? (
    <ol className="steps">
      <li>
        <CopyButton text={syncUrl} label="Copy your sync link" className="btn small" />
      </li>
      <li>
        <a className="btn small" href={s.iosShortcutUrl}>
          Get the Pongal Sync shortcut
        </a>{" "}
        and tap <em>Add Shortcut</em>. Paste your link when it asks.
      </li>
      <li>Run it once from the Shortcuts app and tap <em>Allow</em> for Health.</li>
      <li>
        In Shortcuts, open <em>Automation</em> → <em>+</em> → <em>App</em> → choose <em>WhatsApp</em> → <em>Is Closed</em> → <em>Run Immediately</em> → pick <em>Pongal Sync</em>.
      </li>
    </ol>
  ) : (
    <ol className="steps">
      <li>
        <CopyButton text={syncUrl} label="Copy your sync link" className="btn small" />
      </li>
      <li>
        Open <em>Shortcuts</em> → <em>+</em>. Add <em>Find Health Samples</em>: Type <em>Steps</em>, Start Date <em>is today</em>, Group By <em>Day</em>.
      </li>
      <li>
        Add <em>Get Contents of URL</em>. Paste your link, tap <em>Show More</em>: Method <em>POST</em>, Request Body <em>JSON</em>, add a Number field <em>steps</em> set to <em>Health Samples</em>.
      </li>
      <li>Name it Pongal Sync and run it once. Tap <em>Allow</em> for Health.</li>
      <li>
        Open <em>Automation</em> → <em>+</em> → <em>App</em> → <em>WhatsApp</em> → <em>Is Closed</em> → <em>Run Immediately</em> → <em>Pongal Sync</em>.
      </li>
    </ol>
  );

  const ios = (
    <details className="card device" open={platform !== "android"}>
      <summary>
        <span className="brand-tile">
          <Icon name="brand-apple" size={20} />
        </span>
        <h2>iPhone steps and workouts</h2>
        {live.some((l) => l.source === "apple") ? <span className="pill ok">Working</span> : null}
      </summary>
      <p className="sub">Uses Marrow, a free app that sends your Apple Health data here on its own. About five minutes, once.</p>
      <ol className="steps">
        <li>
          <a className="btn small primary" href="https://apps.apple.com/us/app/marrow-health-export-ai/id6800819435" target="_blank" rel="noreferrer">
            Get Marrow (free)
          </a>{" "}
          and allow it to read Apple Health. Steps and Workouts are the ones that matter.
        </li>
        <li>
          <CopyButton text={syncUrl} label="Copy your sync link" className="btn small" />
        </li>
        <li>
          In Marrow, open <em>Connects</em> → <em>Exports</em> → <em>Custom connection</em> (last in the list), turn on <em>Automated</em>, then tap <em>New Automation</em>. Paste your link as the <em>Address</em>, choose
          Data <em>Workouts</em> and <em>JSON</em>, set it to every <em>1 hour</em>, and tap <em>Run now</em>.
        </li>
        <li>
          Back in <em>Custom connection</em>, tap <em>New Automation</em> again with the same link, this time with Data <em>Health metrics</em>. Tap <em>Run now</em>. That one carries your steps.
        </li>
        <li>
          In iPhone <em>Settings</em> → <em>General</em> → <em>Background App Refresh</em>, leave Marrow on, and don&apos;t swipe Marrow away in the app switcher.
        </li>
      </ol>
      <p className="fine">
        iPhone hides Health data while the phone is locked, so new workouts arrive after you next unlock it, usually within the hour. Marrow&apos;s free plan allows three
        automations; this uses two. If you already pay for Health Auto Export or Health Webhook, paste the same link there instead.
      </p>
      <details className="more">
        <summary>Rather not install an app? Steps only, with a shortcut</summary>
        {shortcutSteps}
        <p className="fine">This sends steps each time you close WhatsApp. Add workouts by hand on the Me page.</p>
      </details>
    </details>
  );

  const android = (
    <details className="card device" open={platform === "android"}>
      <summary>
        <span className="brand-tile">
          <Icon name="brand-android" size={20} />
        </span>
        <h2>Android steps and workouts</h2>
        {live.some((l) => l.source === "android") ? <span className="pill ok">Working</span> : null}
      </summary>
      <p className="sub">Uses HC Webhook, which reads Health Connect, where Samsung Health, Fitbit, Google Fit and most watches save data. About five minutes, once.</p>
      <ol className="steps">
        <li>
          <a className="btn small primary" href="https://github.com/mcnaveen/health-connect-webhook/releases/latest/download/app-foss-release.apk">
            Download HC Webhook (free)
          </a>{" "}
          and open the file. When Android asks, allow your browser to install apps, and if Play Protect warns you, tap <em>Install anyway</em>.
        </li>
        <li>Open it and allow Health Connect access for Steps and Exercise, including access in the background.</li>
        <li>
          <CopyButton text={syncUrl} label="Copy your sync link" className="btn small" /> Paste it in HC Webhook as the webhook URL.
        </li>
        <li>Set the sync interval to 30 minutes and tap Sync now once.</li>
      </ol>
      <p className="fine">
        This free copy comes straight from the developer&apos;s{" "}
        <a href="https://github.com/mcnaveen/health-connect-webhook" target="_blank" rel="noreferrer">
          open-source project
        </a>
        . The same app costs $14.99 on Google Play, which only adds automatic updates. It needs Android 12 or newer. Workouts come through too, so Strava is optional.
      </p>
    </details>
  );

  return (
    <>
      <AutoRefresh seconds={15} />
      <header className="page-head">
        <h1>{sp.welcome ? `Welcome, ${me.name}` : "Sync"}</h1>
        <p className="sub">{sp.welcome ? "Connect your phone and your points come in on their own." : "Set this up once and points come in on their own."}</p>
      </header>
      {live.length === 0 && !stravaOn ? <Art name="sync" className="art-sync" /> : null}

      {msg ? <p className={msg.ok ? "banner ok" : "banner warn"}>{msg.text}</p> : null}

      <section className="card status">
        <h2>Status</h2>
        {live.length === 0 && !stravaOn ? (
          <p className="empty">Nothing connected yet. Pick your phone below.</p>
        ) : (
          <ul className="status-list">
            {stravaOn && !live.some((l) => l.source === "strava") ? (
              <li>
                <Icon name="circle-check" size={18} className="ok-icon" />
                <span className="pill ok">Strava</span> Connected. Waiting for your next workout.
              </li>
            ) : null}
            {live.map((l) => (
              <li key={l.source}>
                <Icon name="circle-check" size={18} className="ok-icon" />
                <span className="pill ok">{SOURCE_LABEL[l.source] ?? l.source}</span> Last sync {l._max.createdAt ? timeAgo(l._max.createdAt) : "never"}
              </li>
            ))}
          </ul>
        )}
        {lastOk ? (
          <p className="sub">
            Latest: {lastOk.summary}, {timeAgo(lastOk.createdAt)}
          </p>
        ) : null}
        {events.length ? (
          <details className="more">
            <summary>Recent syncs</summary>
            <ul className="log">
              {events.map((e) => (
                <li key={e.id} className={e.ok ? "" : "bad"}>
                  <span className="sub">{timeAgo(e.createdAt)}</span> {e.summary}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>


      {stravaOn || stravaReady ? (
        <section className="card device">
          <div className="card-head">
            <span className="brand-tile strava">
              <Icon name="brand-strava" size={20} />
            </span>
            <h2>Workouts via Strava</h2>
            {stravaOn ? <span className="pill ok">Connected</span> : null}
          </div>
          <p>Any watch or app that uploads to Strava works, including Apple Watch, Garmin, Coros, Peloton and Zwift.</p>
          {stravaOn ? (
            <form action={disconnectStrava}>
              <button className="btn ghost small">Disconnect Strava</button>
            </form>
          ) : (
            <a className="btn strava" href="/api/strava/connect">
              Connect Strava
            </a>
          )}
          <p className="fine">Apple Watch: in the Strava app, open Settings → Applications, Services, and Devices → Health, and turn on workout uploads.</p>
        </section>
      ) : null}
      {platform === "android" ? (
        <>
          {android}
          {ios}
        </>
      ) : (
        <>
          {ios}
          {android}
        </>
      )}

      {!stravaReady ? (
        <p className="fine center">
          {isAdmin ? (
            <>
              Strava isn&apos;t switched on yet. <a href="/settings">Set it up in Settings</a> (5 minutes).
            </>
          ) : (
            "Strava connection is coming soon. Until then, phone sync keeps your steps counting, and you can add a workout by hand on the Me page."
          )}
        </p>
      ) : null}

      <section className="card">
        <details>
          <summary>
            <h2>Your sync link</h2>
          </summary>
          <p className="sub">Phone apps send your data to this link. Anyone with it can add data to your account, so keep it private.</p>
          <div className="link-box">
            <code>{syncUrl.replace(/^https?:\/\//, "")}</code>
            <CopyButton text={syncUrl} />
          </div>
          <form action={rotateSyncLink}>
            <button className="link-btn">Make a new link (the old one stops working)</button>
          </form>
        </details>
      </section>
    </>
  );
}

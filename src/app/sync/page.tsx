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
import PhoneSync from "@/components/PhoneSync";
import { ANDROID_APK, ANDROID_APP_VERSION, ANDROID_REPO, appVersion, isOlder, openInAppHref, phoneFrom } from "@/lib/android-app";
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
  const ua = h.get("user-agent");
  const platform = phoneFrom(ua);
  /** Set when this page is open inside the Android app, which syncs by itself. */
  const app = appVersion(ua);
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
          Get the Show Up Sync shortcut
        </a>{" "}
        and tap <em>Add Shortcut</em>. Paste your link when it asks.
      </li>
      <li>Run it once from the Shortcuts app and tap <em>Allow</em> for Health.</li>
      <li>
        In Shortcuts, open <em>Automation</em> → <em>+</em> → <em>App</em> → choose <em>WhatsApp</em> → <em>Is Closed</em> → <em>Run Immediately</em> → pick <em>Show Up Sync</em>.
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
      <li>Name it Show Up Sync and run it once. Tap <em>Allow</em> for Health.</li>
      <li>
        Open <em>Automation</em> → <em>+</em> → <em>App</em> → <em>WhatsApp</em> → <em>Is Closed</em> → <em>Run Immediately</em> → <em>Show Up Sync</em>.
      </li>
    </ol>
  );

  const copy = (
    <div className="step-action">
      <CopyButton text={syncUrl} label="Copy your sync link" className="btn small" />
    </div>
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
      <p className="sub">Marrow is a free app that sends your Apple Health steps and workouts here every hour. Setup takes about five minutes, once.</p>
      <ol className="steps">
        <li>
          <span className="step-title">Install Marrow</span>
          <span className="step-body">
            Open it. If it asks what to set up first, tap <em>Just look around</em>. When iPhone asks about Apple Health, tap <em>Turn On All</em>, then <em>Allow</em>.
          </span>
          <div className="step-action">
            <a className="btn small primary" href="https://apps.apple.com/us/app/marrow-health-export-ai/id6800819435" target="_blank" rel="noreferrer">
              Get Marrow (free)
            </a>
          </div>
        </li>
        <li>
          <span className="step-title">Copy your sync link</span>
          <span className="step-body">It sends data to your account only. Treat it like a password.</span>
          {copy}
        </li>
        <li>
          <span className="step-title">Open Custom connection in Marrow</span>
          <span className="step-body">
            If the button doesn&apos;t open it, go to Marrow&apos;s <em>Connects</em> tab, then <em>Exports</em>, make sure <em>Automated</em> is on, and tap <em>Custom connection</em>. It sits on its
            own below the list of apps.
          </span>
          <div className="step-action">
            <a className="btn small" href="marrow://export/custom">
              Open in Marrow
            </a>
          </div>
        </li>
        <li>
          <span className="step-title">Add the workouts automation</span>
          <span className="step-body">Tap <em>New Automation</em> and fill in:</span>
          <dl className="fields">
            <dt>Address</dt>
            <dd>Paste your sync link</dd>
            <dt>Data</dt>
            <dd>Workouts, JSON</dd>
            <dt>Cadence</dt>
            <dd>Every 1 hour</dd>
          </dl>
          <span className="step-body">
            Tap <em>Run now</em>. The line under it should say the data was delivered.
          </span>
        </li>
        <li>
          <span className="step-title">Add the steps automation</span>
          <span className="step-body">
            Go back to <em>Custom connection</em> and tap <em>New Automation</em> again. Fill it in the same way, except set Data to <em>Health metrics</em>, JSON. Tap <em>Run now</em>.
          </span>
        </li>
        <li>
          <span className="step-title">Let Marrow run in the background</span>
          <span className="step-body">
            In iPhone <em>Settings</em> → <em>General</em> → <em>Background App Refresh</em>, keep Marrow on. Don&apos;t swipe Marrow away in the app switcher.
          </span>
        </li>
        <li className="step-done">
          <span className="step-title">Check it worked</span>
          <span className="step-body">Come back here. Within a minute, Status at the top of this page shows Apple Health with a recent sync time.</span>
        </li>
      </ol>
      <p className="fine">
        iPhone keeps Health data locked while the phone is locked, so a workout arrives after you next unlock, usually within the hour. Marrow&apos;s free plan allows three automations,
        and this uses two. If you already pay for Health Auto Export or Health Webhook, paste the same link there instead.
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
        <h2>Show Up for Android</h2>
        {live.some((l) => l.source === "android") ? <span className="pill ok">Working</span> : null}
      </summary>
      <p className="sub">
        One app does it all: it shows this same Show Up, and sends your steps and workouts about every 30 minutes. It reads Health Connect, where Samsung Health, Fitbit, Google
        Fit, Garmin and most watches save their data.
      </p>
      <ol className="steps">
        <li>
          <span className="step-title">Install Show Up</span>
          <span className="step-body">
            Open the downloaded file. If Android blocks it, tap <em>Settings</em>, turn on <em>Allow from this source</em>, go back and tap <em>Install</em>. If Play Protect asks,
            tap <em>More details</em>, then <em>Install anyway</em>.
          </span>
          <div className="step-action">
            <a className="btn small primary" href={ANDROID_APK}>
              Download Show Up (free)
            </a>
          </div>
        </li>
        <li>
          <span className="step-title">Open it from here</span>
          <span className="step-body">
            {platform !== "android"
              ? "Open this page on your Android phone and tap Open Show Up there."
              : base.startsWith("https://")
                ? "This signs you in. When the app asks for your steps and workouts, turn on Allow all and tap Allow."
                : "This needs the site's public https address. Open Show Up from the link the organiser shared."}
          </span>
          {platform === "android" && base.startsWith("https://") ? (
            <div className="step-action">
              <a className="btn small primary" href={openInAppHref(`${base}/u/${me.loginToken}`, `${base}/sync?app=missing`)}>
                Open Show Up
              </a>
            </div>
          ) : null}
        </li>
        <li className="step-done">
          <span className="step-title">Use the app from now on</span>
          <span className="step-body">If you added Show Up to your home screen from the browser, you can remove that icon. You can remove HC Webhook too, if you have it.</span>
        </li>
      </ol>
      <p className="fine">
        Show Up for Android needs Android 9 or newer. It reads only steps, workouts and workout distance, and sends them only to your account here.{" "}
        <a href={ANDROID_REPO} target="_blank" rel="noreferrer">
          Its source code
        </a>{" "}
        is public, and GitHub builds every release from it. It is based on MC.Naveen&apos;s HC Webhook.
      </p>
    </details>
  );

  const recent = (
    <ul className="log">
      {events.map((e) => (
        <li key={e.id} className={e.ok ? "" : "bad"}>
          <span className="sub">{timeAgo(e.createdAt)}</span> {e.summary}
        </li>
      ))}
    </ul>
  );

  const strava =
    stravaOn || stravaReady ? (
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
        {platform === "android" ? null : (
          <p className="fine">Apple Watch: in the Strava app, open Settings → Applications, Services, and Devices → Health, and turn on workout uploads.</p>
        )}
      </section>
    ) : null;

  if (app) {
    return (
      <>
        <AutoRefresh seconds={15} />
        <header className="page-head">
          <h1>{sp.welcome ? `Welcome, ${me.name}` : "Sync"}</h1>
          <p className="sub">Set this up once and points come in on their own.</p>
        </header>
        {isOlder(app, ANDROID_APP_VERSION) ? (
          <a className="card nudge" href={ANDROID_APK}>
            <span>
              <strong>Update Show Up</strong>
              <span className="sub">Version {ANDROID_APP_VERSION} is out. Install it over this one; you stay signed in.</span>
            </span>
            <span className="btn primary small">Download</span>
          </a>
        ) : null}
        {msg ? <p className={msg.ok ? "banner ok" : "banner warn"}>{msg.text}</p> : null}
        <PhoneSync />
        {strava}
        {events.length ? (
          <section className="card">
            <details>
              <summary>
                <h2>Recent syncs</h2>
              </summary>
              {recent}
            </details>
          </section>
        ) : null}
      </>
    );
  }

  return (
    <>
      <AutoRefresh seconds={15} />
      <header className="page-head">
        <h1>{sp.welcome ? `Welcome, ${me.name}` : "Sync"}</h1>
        <p className="sub">{sp.welcome ? "Connect your phone and your points come in on their own." : "Set this up once and points come in on their own."}</p>
        {platform === "other" ? <p className="fine">Open this page on your phone to set up sync; the steps happen there.</p> : null}
      </header>
      {live.length === 0 && !stravaOn ? <Art name="sync" className="art-sync" /> : null}

      {msg ? <p className={msg.ok ? "banner ok" : "banner warn"}>{msg.text}</p> : null}
      {sp.app === "missing" ? <p className="banner warn">Show Up isn&apos;t on this phone yet, or it&apos;s an older version. Download and install it below, then tap Open Show Up.</p> : null}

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
            {recent}
          </details>
        ) : null}
      </section>

      {platform === "android" ? (
        <>
          {android}
          {strava}
          {ios}
        </>
      ) : (
        <>
          {strava}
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

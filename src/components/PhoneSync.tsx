"use client";

import { useEffect, useState } from "react";
import { onApp, tellApp, type PhoneState } from "@/lib/app-bridge";
import { timeAgo } from "@/lib/time";
import Icon from "./Icon";

/** Phone sync inside the Android app. The app does the work; this shows what it reports and offers the next step. */
export default function PhoneSync() {
  const [phone, setPhone] = useState<PhoneState | null>(null);
  useEffect(() => {
    const stop = onApp((m) => {
      if (m.type === "state") setPhone(m.state);
    });
    const ask = () => tellApp({ type: "state" });
    ask();
    // Also keeps "5 min ago" true while the page stays open.
    const timer = setInterval(ask, 20_000);
    return () => {
      clearInterval(timer);
      stop();
    };
  }, []);

  return (
    <section className="card device">
      <div className="card-head">
        <span className="brand-tile">
          <Icon name="device-mobile" size={20} />
        </span>
        <h2>This phone</h2>
        {phone?.health === "ready" && phone.ok && !phone.empty ? <span className="pill ok">Working</span> : null}
      </div>
      <div aria-live="polite">{phone ? <Body phone={phone} /> : <p className="sub">Checking this phone.</p>}</div>
      <button type="button" className="link-btn" onClick={() => tellApp({ type: "about" })}>
        What the app reads and where it goes
      </button>
    </section>
  );
}

function Body({ phone }: { phone: PhoneState }) {
  switch (phone.health) {
    case "none":
      return <p>This phone can&apos;t run Health Connect, so Show Up can&apos;t read your steps here. Connect Strava, or enter steps by hand on the Me page.</p>;
    case "install":
    case "update":
      return (
        <>
          <p>
            {phone.health === "install"
              ? "Show Up reads your steps and workouts from Health Connect, a free Google app that isn't on this phone yet."
              : "Health Connect needs an update before Show Up can read your steps and workouts."}
          </p>
          <button type="button" className="btn primary" onClick={() => tellApp({ type: "store" })}>
            {phone.health === "install" ? "Get Health Connect" : "Update Health Connect"}
          </button>
        </>
      );
    case "ask":
      return (
        <>
          <p>Show Up reads your steps, workouts and workout distance from Health Connect, where Samsung Health, Fitbit, Google Fit, Garmin and most watches save them. It reads nothing else.</p>
          <button type="button" className="btn primary" onClick={() => tellApp({ type: "health" })}>
            Allow access
          </button>
        </>
      );
  }
  return (
    <>
      {phone.at ? (
        <p>
          <strong>{phone.ok ? `Last sync ${timeAgo(new Date(phone.at))}` : `Sync didn't work ${timeAgo(new Date(phone.at))}`}</strong>
          {phone.text ? <span className="sync-text">{phone.text}</span> : null}
        </p>
      ) : (
        <p>Ready to send your first steps.</p>
      )}
      {phone.empty ? (
        <div className="banner warn">
          <p>Health Connect has no steps or workouts yet. Open it, tap App permissions, choose your fitness app, and allow Steps and Exercise.</p>
          <button type="button" className="btn small" onClick={() => tellApp({ type: "settings" })}>
            Open Health Connect
          </button>
        </div>
      ) : null}
      {phone.background === false || !phone.battery ? (
        <ul className="todo">
          {phone.background === false ? (
            <li>
              <span>
                <strong>Sync while the app is closed</strong>
                <span className="sub">Without this, points only arrive when you open Show Up.</span>
              </span>
              <button type="button" className="btn small primary" onClick={() => tellApp({ type: "background" })}>
                Allow
              </button>
            </li>
          ) : null}
          {!phone.battery ? (
            <li>
              <span>
                <strong>Keep syncing on low battery</strong>
                <span className="sub">Android pauses apps you haven&apos;t opened for a while.</span>
              </span>
              <button type="button" className="btn small primary" onClick={() => tellApp({ type: "battery" })}>
                Allow
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
      <button type="button" className="btn" disabled={phone.busy} onClick={() => tellApp({ type: "sync" })}>
        {phone.busy ? "Syncing" : "Sync now"}
      </button>
      <p className="fine">
        {phone.background === null
          ? "This phone only lets Show Up read your steps while it's open. Open it once a day to send them."
          : "Show Up sends the last 7 days about every 30 minutes, so a late watch upload still counts."}
      </p>
    </>
  );
}

/**
 * Background jobs, started once per server process:
 *  - every hour: re-read the last 3 days from Strava for everyone connected (catches missed webhooks)
 *  - at boot: make sure the Strava webhook subscription points at this server
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DISABLE_JOBS === "1") return;
  const { pollAll, ensureWebhookSubscription, stravaConfigured } = await import("./lib/strava");

  const HOUR = 60 * 60 * 1000;
  const run = async () => {
    if (!(await stravaConfigured())) return;
    try {
      const r = await pollAll();
      if (r.users) console.log(`[strava-poll] ${r.users} users, ${r.activities} activities${r.errors.length ? `, errors: ${r.errors.join("; ")}` : ""}`);
    } catch (e) {
      console.error("[strava-poll] failed", (e as Error).message);
    }
  };
  setTimeout(() => {
    stravaConfigured()
      .then((on) => (on ? ensureWebhookSubscription() : "skipped (Strava not configured)"))
      .then((m) => console.log(`[strava-webhook] ${m}`)).catch((e) => console.error("[strava-webhook]", (e as Error).message));
    run();
  }, 15_000);
  setInterval(run, HOUR).unref();
}

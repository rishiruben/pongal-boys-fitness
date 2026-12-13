/**
 * Strava: OAuth connect, webhook events, and an hourly safety-net poll.
 * Docs: https://developers.strava.com/docs/webhooks/ and /docs/authentication/
 */
import prisma from "./db";
import { normalizeActivityType } from "./activities";
import { logSync, upsertActivities } from "./ingest";
import { localDate } from "./time";
import { getSettings } from "./settings";

const API = "https://www.strava.com/api/v3";

export interface StravaCreds {
  clientId: string;
  clientSecret: string;
}

/** Client ID/secret from .env, or as pasted by the organiser on the Settings page. */
export async function stravaCreds(): Promise<StravaCreds | null> {
  let clientId = process.env.STRAVA_CLIENT_ID || "";
  let clientSecret = process.env.STRAVA_CLIENT_SECRET || "";
  if (!clientId || !clientSecret) {
    const rows = await prisma.setting.findMany({ where: { key: { in: ["stravaClientId", "stravaClientSecret"] } } });
    const m = new Map(rows.map((r) => [r.key, r.value]));
    clientId = m.get("stravaClientId") || "";
    clientSecret = m.get("stravaClientSecret") || "";
  }
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export async function stravaConfigured(): Promise<boolean> {
  return (await stravaCreds()) !== null;
}

export function publicBaseUrl(fallbackOrigin?: string): string {
  return (process.env.PUBLIC_BASE_URL || fallbackOrigin || "http://localhost:3000").replace(/\/$/, "");
}

export function authorizeUrl(origin: string, state: string, clientId: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: `${publicBaseUrl(origin)}/api/strava/callback`,
    approval_prompt: "auto",
    scope: "read,activity:read_all",
    state,
  });
  return `https://www.strava.com/oauth/authorize?${params}`;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  athlete?: { id: number; firstname?: string };
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const creds = await stravaCreds();
  if (!creds) throw new Error("Strava is not configured");
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: creds.clientId, client_secret: creds.clientSecret, ...body }),
  });
  if (!res.ok) throw new Error(`Strava token request failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

export async function exchangeCode(code: string) {
  return tokenRequest({ code, grant_type: "authorization_code" });
}

type StravaUser = { id: string; stravaAccessToken: string | null; stravaRefreshToken: string | null; stravaExpiresAt: number | null };

async function accessToken(user: StravaUser): Promise<string> {
  if (!user.stravaRefreshToken) throw new Error("Strava not connected");
  const now = Math.floor(Date.now() / 1000);
  if (user.stravaAccessToken && user.stravaExpiresAt && user.stravaExpiresAt - 300 > now) return user.stravaAccessToken;
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: user.stravaRefreshToken });
  await prisma.user.update({
    where: { id: user.id },
    data: { stravaAccessToken: t.access_token, stravaRefreshToken: t.refresh_token, stravaExpiresAt: t.expires_at },
  });
  return t.access_token;
}

async function api<T>(user: StravaUser, path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${await accessToken(user)}` } });
  if (res.status === 404) throw Object.assign(new Error("not found"), { status: 404 });
  if (!res.ok) throw new Error(`Strava API ${path} failed (${res.status})`);
  return res.json() as Promise<T>;
}

export interface StravaActivity {
  id: number;
  name: string;
  sport_type?: string;
  type?: string;
  start_date: string;
  start_date_local: string;
  moving_time: number;
  elapsed_time: number;
  distance: number;
  average_heartrate?: number;
  calories?: number;
  kilojoules?: number;
  manual?: boolean;
}

export function mapStravaActivity(a: StravaActivity) {
  const raw = a.sport_type || a.type || "Workout";
  return {
    source: "strava",
    externalId: String(a.id),
    type: normalizeActivityType(raw),
    rawType: raw,
    title: a.name,
    startTime: new Date(a.start_date),
    durationSec: a.moving_time || a.elapsed_time || 0,
    distanceM: a.distance > 0 ? a.distance : null,
    calories: a.calories ?? (a.kilojoules ? a.kilojoules / 4.184 : null),
    avgHr: a.average_heartrate ?? null,
    // start_date_local is the athlete's wall clock with a fake "Z"; its date part is the local day.
    localDate: a.start_date_local.slice(0, 10),
  };
}

/** Pull one activity (webhook create/update). */
export async function importActivity(userId: string, activityId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  try {
    const a = await api<StravaActivity>(user, `/activities/${activityId}`);
    await upsertActivities(userId, [mapStravaActivity(a)]);
    await logSync(userId, "strava", true, `Got “${a.name}” from Strava`);
  } catch (e) {
    if ((e as { status?: number }).status === 404) {
      // Private or deleted before we fetched it.
      await prisma.activity.deleteMany({ where: { userId, source: "strava", externalId: activityId } });
      return;
    }
    await logSync(userId, "strava", false, (e as Error).message);
    throw e;
  }
}

/** Fetch every activity since `afterUnix` (used after connecting and by the hourly poll). */
export async function pollUser(userId: string, afterUnix: number): Promise<number> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  let page = 1;
  let n = 0;
  for (;;) {
    const list = await api<StravaActivity[]>(user, `/athlete/activities?after=${afterUnix}&per_page=100&page=${page}`);
    if (!list.length) break;
    n += await upsertActivities(userId, list.map(mapStravaActivity));
    if (list.length < 100 || page >= 5) break;
    page++;
  }
  await prisma.user.update({ where: { id: userId }, data: { stravaLastPollAt: new Date() } });
  return n;
}

/** Initial import after connecting: everything since the earliest of their unfinished competitions started. */
export async function backfill(userId: string) {
  const s = await getSettings();
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const earliest = await prisma.competition.findFirst({
    where: { endDate: { gte: yesterday }, members: { some: { userId } } },
    orderBy: { startDate: "asc" },
    select: { startDate: true },
  });
  const from = earliest?.startDate ?? s.startDate;
  const after = Math.floor(new Date(`${from}T00:00:00Z`).getTime() / 1000) - 14 * 3600;
  const n = await pollUser(userId, after);
  await logSync(userId, "strava", true, n ? `Connected Strava and imported ${n} workout${n === 1 ? "" : "s"}` : "Connected Strava — new workouts will appear automatically");
  return n;
}

/** Safety net for missed webhooks: re-read the last 3 days for everyone connected. */
export async function pollAll(): Promise<{ users: number; activities: number; errors: string[] }> {
  const users = await prisma.user.findMany({ where: { stravaRefreshToken: { not: null } } });
  const after = Math.floor(Date.now() / 1000) - 3 * 86400;
  let activities = 0;
  const errors: string[] = [];
  for (const u of users) {
    try {
      activities += await pollUser(u.id, after);
    } catch (e) {
      errors.push(`${u.name}: ${(e as Error).message}`);
    }
  }
  return { users: users.length, activities, errors };
}

export interface WebhookEvent {
  object_type: "activity" | "athlete";
  object_id: number;
  aspect_type: "create" | "update" | "delete";
  owner_id: number;
  updates?: Record<string, string>;
}

export async function handleWebhookEvent(ev: WebhookEvent) {
  const user = await prisma.user.findUnique({ where: { stravaAthleteId: String(ev.owner_id) } });
  if (!user) return;
  if (ev.object_type === "athlete" && ev.updates?.authorized === "false") {
    await prisma.user.update({
      where: { id: user.id },
      data: { stravaAthleteId: null, stravaAccessToken: null, stravaRefreshToken: null, stravaExpiresAt: null },
    });
    await logSync(user.id, "strava", false, "Strava access was revoked — reconnect to keep syncing");
    return;
  }
  if (ev.object_type !== "activity") return;
  if (ev.aspect_type === "delete") {
    await prisma.activity.deleteMany({ where: { userId: user.id, source: "strava", externalId: String(ev.object_id) } });
    return;
  }
  await importActivity(user.id, String(ev.object_id));
}

/**
 * Make sure Strava pushes events to PUBLIC_BASE_URL/api/strava/webhook.
 * Strava allows one subscription per app; a stale one (old URL) is replaced.
 */
export async function ensureWebhookSubscription(): Promise<string> {
  const base = process.env.PUBLIC_BASE_URL;
  if (!base || !base.startsWith("https://")) return "skipped (PUBLIC_BASE_URL is not https)";
  const creds = await stravaCreds();
  if (!creds) return "skipped (Strava not configured)";
  const callback = `${base.replace(/\/$/, "")}/api/strava/webhook`;
  const auth = `client_id=${encodeURIComponent(creds.clientId)}&client_secret=${encodeURIComponent(creds.clientSecret)}`;
  const listRes = await fetch(`${API}/push_subscriptions?${auth}`);
  if (!listRes.ok) return `could not list subscriptions (${listRes.status})`;
  const subs = (await listRes.json()) as { id: number; callback_url: string }[];
  if (subs.some((s) => s.callback_url === callback)) return `already subscribed (${callback})`;
  for (const s of subs) await fetch(`${API}/push_subscriptions/${s.id}?${auth}`, { method: "DELETE" });
  const body = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    callback_url: callback,
    verify_token: process.env.STRAVA_VERIFY_TOKEN || "pongal",
  });
  const res = await fetch(`${API}/push_subscriptions`, { method: "POST", body });
  return res.ok ? `subscribed ${callback}` : `subscribe failed (${res.status}): ${(await res.text()).slice(0, 200)}`;
}

/** Today's date for a user, for "today" cards. */
export function userToday(tz: string) {
  return localDate(new Date(), tz);
}

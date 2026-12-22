"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/db";
import { getKind, normalizeActivityType } from "@/lib/activities";
import { getSettings, saveSettings, token } from "@/lib/settings";
import { currentUser, endSession, requireUser, startSession } from "@/lib/session";
import { logSync, upsertActivities, upsertSteps } from "@/lib/ingest";
import { isValidTimeZone, localDate } from "@/lib/time";
import { ensureWebhookSubscription } from "@/lib/strava";
import { isTheme } from "@/lib/themes";
import { isMode, isRaceView, saveMode, saveRaceView } from "@/lib/appearance";
import { findOpenByCode, openFirstCompetition, rememberCompetition } from "@/lib/competitions";
import { isCode } from "@/lib/competition-core";

const clean = (v: FormDataEntryValue | null, max = 60) => String(v ?? "").trim().slice(0, max);

export interface FormState {
  ok?: boolean;
  error?: string;
  message?: string;
}

/** Join with the invite code (or create the challenge if nobody has joined yet). */
export async function joinChallenge(_: FormState, form: FormData): Promise<FormState> {
  const settings = await getSettings();
  const count = await prisma.user.count();
  const code = clean(form.get("code"), 40);
  if (code !== settings.joinCode) return { error: "That invite link has expired. Ask the group for a fresh one." };
  const name = clean(form.get("name"), 30);
  if (name.length < 2) return { error: "Please enter your name (at least 2 letters)." };
  const emoji = clean(form.get("emoji"), 8) || "💪";
  const tzRaw = clean(form.get("timezone"), 60);
  const timezone = isValidTimeZone(tzRaw) ? tzRaw : settings.timezone;
  const taken = await prisma.user.findFirst({ where: { name } });
  if (taken) return { error: `Someone called “${name}” already joined. If that's you, use your personal sign-in link; otherwise add an initial.` };

  const user = await prisma.user.create({ data: { name, emoji, timezone, loginToken: token(18), syncToken: token(18) } });
  if (count === 0) await saveSettings({ adminUserId: user.id });
  await startSession(user.loginToken);
  // An invite shared from a competition carries its code: join that competition straight away.
  // A plain app invite (the links already in the group chat) joins the original group competition,
  // so nobody who joins that way lands in "You're not in a competition yet".
  const competitionCode = clean(form.get("competitionCode"), 8);
  const comp = isCode(competitionCode) ? await findOpenByCode(competitionCode) : await openFirstCompetition();
  if (comp) {
    // upsert: ensureFirstCompetition may already have added this brand-new person.
    await prisma.membership.upsert({
      where: { competitionId_userId: { competitionId: comp.id, userId: user.id } },
      create: { competitionId: comp.id, userId: user.id },
      update: {},
    });
    await rememberCompetition(comp.id);
  }
  redirect("/sync?welcome=1");
}

export async function signOut() {
  await endSession();
  redirect("/");
}

export async function toggleCheer(activityId: string) {
  const me = await requireUser();
  const existing = await prisma.cheer.findUnique({ where: { activityId_fromUserId: { activityId, fromUserId: me.id } } });
  if (existing) await prisma.cheer.delete({ where: { id: existing.id } });
  else {
    const a = await prisma.activity.findUnique({ where: { id: activityId }, select: { userId: true } });
    if (!a || a.userId === me.id) return;
    await prisma.cheer.create({ data: { activityId, fromUserId: me.id } });
  }
  // Cheers show on the Board and on player pages.
  revalidatePath("/", "layout");
}

/** Manual workout — for anything a watch didn't record (cricket nets, a gym session without a watch). */
export async function addWorkout(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const type = normalizeActivityType(clean(form.get("type"), 40));
  const minutes = Number(clean(form.get("minutes"), 6));
  const km = Number(clean(form.get("km"), 8) || "0");
  const date = clean(form.get("date"), 10) || localDate(new Date(), me.timezone);
  const today = localDate(new Date(), me.timezone);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return { error: "Pick today or an earlier day." };
  if (!Number.isFinite(minutes) || minutes < 2 || minutes > 600) return { error: "Minutes should be between 2 and 600." };
  if (!Number.isFinite(km) || km < 0 || km > 300) return { error: "Distance looks off." };
  const kind = getKind(type);
  if (kind.mode === "distance" && km === 0 && !["run", "walk", "ride", "swim", "row", "hike"].includes(type)) {
    // fine: falls back to minutes
  }
  const start = new Date(`${date}T12:00:00Z`);
  await upsertActivities(me.id, [{
    source: "manual",
    externalId: token(9),
    type,
    rawType: kind.label,
    title: clean(form.get("title"), 60) || null,
    startTime: start,
    durationSec: Math.round(minutes * 60),
    distanceM: km > 0 ? km * 1000 : null,
    calories: null,
    avgHr: null,
    localDate: date,
  }]);
  await logSync(me.id, "manual", true, `Added ${kind.label.toLowerCase()} by hand`);
  revalidatePath("/");
  revalidatePath("/me");
  return { ok: true, message: `Added ${minutes} min of ${kind.label.toLowerCase()}.` };
}

/** Manual steps for a day — replaces any earlier manual entry for that day. */
export async function setSteps(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const steps = Number(clean(form.get("steps"), 8).replace(/,/g, ""));
  const date = clean(form.get("date"), 10) || localDate(new Date(), me.timezone);
  if (!Number.isFinite(steps) || steps < 0 || steps > 100000) return { error: "Steps should be between 0 and 100,000." };
  if (date > localDate(new Date(), me.timezone)) return { error: "Pick today or an earlier day." };
  await upsertSteps(me.id, [{ sourceKey: "manual", recordKey: `day:${date}`, localDate: date, count: Math.round(steps) }]);
  revalidatePath("/");
  revalidatePath("/me");
  return { ok: true, message: `Saved ${Math.round(steps).toLocaleString("en-US")} steps.` };
}

export async function deleteActivity(activityId: string) {
  const me = await requireUser();
  await prisma.activity.deleteMany({ where: { id: activityId, userId: me.id, source: "manual" } });
  revalidatePath("/");
  revalidatePath("/me");
}

export async function addMeal(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const s = await getSettings();
  if (!s.foodEnabled) return { error: "Food logging is switched off." };
  const text = clean(form.get("text"), 200);
  if (text.length < 2) return { error: "What did you eat?" };
  await prisma.meal.create({ data: { userId: me.id, localDate: localDate(new Date(), me.timezone), text } });
  revalidatePath("/me");
  return { ok: true, message: "Logged." };
}

export async function updateProfile(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const name = clean(form.get("name"), 30);
  const emoji = clean(form.get("emoji"), 8) || me.emoji;
  const tz = clean(form.get("timezone"), 60);
  if (name.length < 2) return { error: "Name is too short." };
  const clash = await prisma.user.findFirst({ where: { name, NOT: { id: me.id } } });
  if (clash) return { error: "Someone else already uses that name." };
  await prisma.user.update({ where: { id: me.id }, data: { name, emoji, timezone: isValidTimeZone(tz) ? tz : me.timezone } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

export async function disconnectStrava() {
  const me = await requireUser();
  await prisma.user.update({ where: { id: me.id }, data: { stravaAthleteId: null, stravaAccessToken: null, stravaRefreshToken: null, stravaExpiresAt: null } });
  revalidatePath("/sync");
}

/** New sync link (if the old one leaked). */
export async function rotateSyncLink() {
  const me = await requireUser();
  await prisma.user.update({ where: { id: me.id }, data: { syncToken: token(18) } });
  revalidatePath("/sync");
}

export async function updateChallenge(_: FormState, form: FormData): Promise<FormState> {
  const me = await currentUser();
  const s = await getSettings();
  if (!me || me.id !== s.adminUserId) return { error: "Only the organiser can change these settings." };
  const tz = clean(form.get("timezone"), 60);
  await saveSettings({
    name: clean(form.get("name"), 50) || s.name,
    tagline: clean(form.get("tagline"), 80),
    timezone: isValidTimeZone(tz) ? tz : s.timezone,
    foodEnabled: form.get("foodEnabled") === "on",
    iosShortcutUrl: clean(form.get("iosShortcutUrl"), 300),
  });
  if (form.get("newInvite") === "on") await saveSettings({ joinCode: token(6).replace(/[-_]/g, "x") });
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved." };
}

/** Organiser pastes the Strava API app's Client ID and Secret (no server login needed). */
export async function saveStravaApp(_: FormState, form: FormData): Promise<FormState> {
  const me = await currentUser();
  const s = await getSettings();
  if (!me || me.id !== s.adminUserId) return { error: "Only the organiser can change this." };
  const clientId = clean(form.get("clientId"), 20);
  const clientSecret = clean(form.get("clientSecret"), 80);
  if (!/^\d{3,12}$/.test(clientId)) return { error: "The Client ID is the short number at the top of strava.com/settings/api." };
  if (!/^[0-9a-f]{40}$/i.test(clientSecret)) return { error: "The Client Secret is a 40-character code. Tap Show on strava.com/settings/api and copy it." };
  for (const [key, value] of [
    ["stravaClientId", clientId],
    ["stravaClientSecret", clientSecret],
  ]) {
    await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
  let note = "";
  try {
    note = await ensureWebhookSubscription();
  } catch (e) {
    note = (e as Error).message;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `Strava saved. Webhook: ${note}` };
}

/** Organiser picks the accent colour for everyone. */
export async function setTheme(theme: string) {
  const me = await requireUser();
  const s = await getSettings();
  if (me.id !== s.adminUserId || !isTheme(theme)) return;
  await saveSettings({ theme });
  revalidatePath("/", "layout");
}

/** Light, dark or follow the phone. Per device, so it needs no account change. */
export async function setMode(mode: string) {
  if (!isMode(mode)) return;
  await saveMode(mode);
  revalidatePath("/", "layout");
}

/** Remembers whether this device shows the race as a track or as a season. */
export async function setRaceView(view: string) {
  if (isRaceView(view)) await saveRaceView(view);
}

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import prisma from "@/lib/db";
import { requireUser } from "@/lib/session";
import { canManage, codeTriesLeft, COMP_COOKIE, findOpenByCode, freeCode, markCompetitionsSetUp, recordWrongCode, rememberCompetition } from "@/lib/competitions";
import { isCode } from "@/lib/competition-core";
import { clearDoubled, setDoubled } from "@/lib/double-points";
import { daysBetween, localDate } from "@/lib/time";
import type { FormState } from "./actions";

const clean = (v: FormDataEntryValue | null, max = 60) => String(v ?? "").trim().slice(0, max);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Unfinished competitions one person may run at once, so nobody can fill the code space. */
const MAX_OPEN_PER_PERSON = 10;

function refresh() {
  revalidatePath("/", "layout");
}

/** Show one of your competitions on the Board. */
export async function openCompetition(competitionId: string) {
  const me = await requireUser();
  const m = await prisma.membership.findUnique({ where: { competitionId_userId: { competitionId, userId: me.id } } });
  if (!m) redirect("/");
  await rememberCompetition(competitionId);
  refresh();
  redirect("/");
}

/**
 * Organiser: delete a competition for everyone in it, with its teams.
 * Workouts and steps belong to people, not competitions, so they stay and still count elsewhere.
 */
export async function deleteCompetition(competitionId: string) {
  const me = await requireUser();
  const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
  if (!comp || !(await canManage(comp, me.id))) redirect("/");
  await markCompetitionsSetUp();
  await prisma.competition.delete({ where: { id: competitionId } });
  await clearDoubled(competitionId);
  const jar = await cookies();
  if (jar.get(COMP_COOKIE)?.value === competitionId) jar.delete(COMP_COOKIE);
  refresh();
  redirect("/");
}

/** Organiser: open this competition's Teams page. */
export async function manageTeams(competitionId: string) {
  const me = await requireUser();
  const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
  if (!comp || !(await canManage(comp, me.id))) redirect("/");
  const m = await prisma.membership.findUnique({ where: { competitionId_userId: { competitionId, userId: me.id } } });
  if (!m) await prisma.membership.create({ data: { competitionId, userId: me.id } });
  await rememberCompetition(competitionId);
  refresh();
  redirect("/teams");
}

/** Check a 4-digit code, then show the competition before joining. Wrong codes are rate-limited. */
export async function lookupCode(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const code = clean(form.get("code"), 12).replace(/\D/g, "");
  if (!isCode(code)) return { error: "Codes are 4 numbers." };
  if (!codeTriesLeft(me.id)) return { error: "Too many wrong codes. Try again in an hour." };
  if (!(await findOpenByCode(code))) {
    recordWrongCode(me.id);
    return { error: "No competition has that code. Check it with whoever shared it." };
  }
  redirect(`/compete/join/${code}`);
}

/** Join by code (the code, not the id, so knowing the code stays the only way in). */
export async function joinCompetition(code: string) {
  const me = await requireUser();
  if (!isCode(code) || !codeTriesLeft(me.id)) redirect("/");
  const comp = await findOpenByCode(code);
  if (!comp) {
    recordWrongCode(me.id);
    redirect("/");
  }
  await prisma.membership.upsert({
    where: { competitionId_userId: { competitionId: comp.id, userId: me.id } },
    create: { competitionId: comp.id, userId: me.id },
    update: {},
  });
  await rememberCompetition(comp.id);
  refresh();
  const teams = comp.teamsOn ? await prisma.team.count({ where: { competitionId: comp.id } }) : 0;
  redirect(teams > 0 ? "/team" : "/");
}

function checkDetails(form: FormData, today: string): { name: string; startDate: string; endDate: string; teamsOn: boolean } | { error: string } {
  const name = clean(form.get("name"), 40);
  const startDate = clean(form.get("startDate"), 10);
  const endDate = clean(form.get("endDate"), 10);
  if (name.length < 2) return { error: "Give it a name (at least 2 letters)." };
  if (!DATE.test(startDate) || !DATE.test(endDate) || endDate < startDate) return { error: "Check the dates: the end can't be before the start." };
  if (daysBetween(startDate, endDate) > 365) return { error: "Keep it to a year or less." };
  if (endDate < today) return { error: "Those dates are already over. Pick dates that include today or later." };
  return { name, startDate, endDate, teamsOn: form.get("teamsOn") === "on" };
}

/** Start a competition. You're its first member and its organiser; it gets a fresh 4-digit code. */
export async function createCompetition(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const today = localDate(new Date(), me.timezone);
  const details = checkDetails(form, today);
  if ("error" in details) return details;
  const open = await prisma.competition.count({ where: { createdById: me.id, endDate: { gte: today } } });
  if (open >= MAX_OPEN_PER_PERSON) return { error: `You already run ${MAX_OPEN_PER_PERSON} competitions. Let one finish first.` };
  const comp = await prisma.competition.create({
    data: { ...details, code: await freeCode(), createdById: me.id, members: { create: { userId: me.id } } },
  });
  await rememberCompetition(comp.id);
  refresh();
  redirect(`/compete/${comp.id}/ready`);
}

/** Organiser: one person's points count twice in this competition, under a name everyone in it sees. */
export async function startDouble(competitionId: string, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
  if (!comp || !(await canManage(comp, me.id))) return { error: "Only the organiser can change this competition." };
  const userId = clean(form.get("userId"));
  const m = await prisma.membership.findUnique({ where: { competitionId_userId: { competitionId, userId } } });
  if (!m) return { error: "Pick someone in this competition." };
  await setDoubled(competitionId, userId, clean(form.get("name"), 30));
  refresh();
  return { ok: true };
}

/** Organiser: back to ordinary points. */
export async function stopDouble(competitionId: string, userId: string) {
  const me = await requireUser();
  const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
  if (!comp || !(await canManage(comp, me.id))) redirect("/");
  await setDoubled(competitionId, userId, null);
  refresh();
}

/** Rename, change dates, or switch teams on or off (organiser only). */
export async function updateCompetition(competitionId: string, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
  if (!comp || !(await canManage(comp, me.id))) return { error: "Only the organiser can change this competition." };
  const details = checkDetails(form, localDate(new Date(), me.timezone));
  if ("error" in details) return details;
  await prisma.competition.update({ where: { id: competitionId }, data: details });
  refresh();
  redirect("/");
}

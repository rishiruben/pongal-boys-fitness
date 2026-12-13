"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/db";
import { currentUser, requireUser } from "@/lib/session";
import { canManage } from "@/lib/competitions";
import { isTeamColor, TEAM_COLORS } from "@/lib/teams";
import type { FormState } from "./actions";

const clean = (v: FormDataEntryValue | null, max = 60) => String(v ?? "").trim().slice(0, max);

/**
 * The signed-in person if they may manage this competition's teams (its creator or the app
 * organiser), else null. Every team change checks this: server actions can be called directly.
 */
async function managerOf(competitionId: string) {
  const me = await currentUser();
  if (!me) return null;
  const comp = await prisma.competition.findUnique({ where: { id: competitionId }, select: { createdById: true } });
  if (!comp) return null;
  return (await canManage(comp, me.id)) ? me : null;
}

function refresh() {
  revalidatePath("/", "layout");
}

async function checkTeamFields(competitionId: string, form: FormData, exceptId?: string): Promise<{ name: string; color: string } | { error: string }> {
  const name = clean(form.get("name"), 30);
  const color = clean(form.get("color"), 20);
  if (name.length < 2) return { error: "Give the team a name (at least 2 letters)." };
  if (!isTeamColor(color)) return { error: "Pick a colour." };
  const others = await prisma.team.findMany({
    where: { competitionId, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { name: true, color: true },
  });
  if (others.some((t) => t.name.toLowerCase() === name.toLowerCase())) return { error: `There's already a team called “${name}”.` };
  if (others.some((t) => t.color === color)) return { error: "Another team already uses that colour." };
  return { name, color };
}

export async function createTeam(competitionId: string, _: FormState, form: FormData): Promise<FormState> {
  if (!(await managerOf(competitionId))) return { error: "Only the organiser can change teams." };
  if ((await prisma.team.count({ where: { competitionId } })) >= TEAM_COLORS.length) return { error: `A competition can have up to ${TEAM_COLORS.length} teams.` };
  const fields = await checkTeamFields(competitionId, form);
  if ("error" in fields) return fields;
  await prisma.team.create({ data: { ...fields, competitionId } });
  refresh();
  return { ok: true, message: `Added ${fields.name}.` };
}

export async function updateTeam(teamId: string, _: FormState, form: FormData): Promise<FormState> {
  const team = await prisma.team.findUnique({ where: { id: teamId }, select: { competitionId: true } });
  if (!team) return { error: "That team no longer exists." };
  if (!(await managerOf(team.competitionId))) return { error: "Only the organiser can change teams." };
  const fields = await checkTeamFields(team.competitionId, form, teamId);
  if ("error" in fields) return fields;
  await prisma.team.update({ where: { id: teamId }, data: fields });
  refresh();
  redirect("/teams");
}

/** Deleting a team keeps its people (and their points); they become "not on a team". */
export async function deleteTeam(teamId: string) {
  const team = await prisma.team.findUnique({ where: { id: teamId }, select: { competitionId: true } });
  if (!team || !(await managerOf(team.competitionId))) redirect("/teams");
  await prisma.$transaction([
    prisma.membership.updateMany({ where: { teamId }, data: { teamId: null } }),
    prisma.team.deleteMany({ where: { id: teamId } }),
  ]);
  refresh();
  redirect("/teams");
}

/** Organiser moves someone to another team (or off all teams) within one competition. Their points go with them. */
export async function moveMember(form: FormData) {
  const competitionId = clean(form.get("competitionId"), 60);
  if (!(await managerOf(competitionId))) redirect("/");
  const userId = clean(form.get("userId"), 60);
  const teamId = clean(form.get("teamId"), 60);
  const teamOk = !teamId || (await prisma.team.findFirst({ where: { id: teamId, competitionId }, select: { id: true } }));
  if (teamOk) {
    await prisma.membership.updateMany({ where: { competitionId, userId }, data: { teamId: teamId || null } });
    refresh();
  }
  redirect("/teams");
}

/** A member picks their own team in a competition, once. After that only the organiser can move them. */
export async function pickTeam(competitionId: string, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const mine = await prisma.membership.findUnique({ where: { competitionId_userId: { competitionId, userId: me.id } } });
  if (!mine) return { error: "Join the competition first." };
  if (mine.teamId) redirect("/welcome");
  const teamId = clean(form.get("teamId"), 60);
  if (!teamId) return { error: "Pick a team first." };
  if (!(await prisma.team.findFirst({ where: { id: teamId, competitionId }, select: { id: true } }))) return { error: "That team no longer exists. Pick another." };
  // Only sets the team if they still have none, so two quick taps can't switch teams.
  await prisma.membership.updateMany({ where: { id: mine.id, teamId: null }, data: { teamId } });
  refresh();
  redirect("/welcome");
}

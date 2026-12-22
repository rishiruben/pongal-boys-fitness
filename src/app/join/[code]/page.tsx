import { redirect } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { currentUser } from "@/lib/session";
import prisma from "@/lib/db";
import { findOpenByCode } from "@/lib/competitions";
import { isCode } from "@/lib/competition-core";
import { JoinForm } from "@/components/forms";
import Avatar from "@/components/Avatar";
import Art from "@/components/Art";
import { formatDay } from "@/lib/time";

/**
 * App invite (/join/<invite code>). Shared from a competition it also carries that competition's
 * 4-digit code (?c=4827), so the new person lands straight in it.
 */
export default async function JoinPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { code } = await params;
  const sp = await searchParams;
  const c = sp.c && isCode(sp.c) ? sp.c : "";
  const me = await currentUser();
  // Already in the app: go to the competition preview instead of making a second account.
  if (me) redirect(c ? `/compete/join/${c}` : "/");
  const s = await getSettings();
  if (code !== s.joinCode) {
    return (
      <section className="welcome">
        <h1>This invite link no longer works</h1>
        <p className="lead">Ask someone in the group to share the current link from the app.</p>
      </section>
    );
  }
  const comp = c ? await findOpenByCode(c) : null;
  const members = comp
    ? (await prisma.membership.findMany({ where: { competitionId: comp.id }, include: { user: { select: { id: true, name: true } } }, orderBy: { joinedAt: "asc" } })).map((m) => m.user)
    : await prisma.user.findMany({ select: { id: true, name: true }, orderBy: { createdAt: "asc" } });

  return (
    <section className="welcome">
      <Art name="hero" />
      <h1>{comp?.name ?? s.name}</h1>
      <p className="lead">
        {comp ? `${formatDay(comp.startDate)} to ${formatDay(comp.endDate)}. ` : ""}Steps and workouts earn points, synced from your phone or Strava.
      </p>
      {members.length ? (
        <div className="members">
          <span className="stack-avatars" aria-hidden>
            {members.slice(0, 6).map((m, i) => (
              <Avatar key={m.id} name={m.name} index={i} />
            ))}
          </span>
          <span className="sub">{members.length === 1 ? `${members[0].name} has joined` : `${members.length} people have joined`}</span>
        </div>
      ) : null}
      <div className="card">
        <JoinForm code={code} competitionCode={comp ? c : ""} />
      </div>
    </section>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { canManage } from "@/lib/competitions";
import { EditCompetitionForm } from "@/components/CompeteForms";
import { manageTeams } from "../../../compete-actions";

/** Organiser: rename, change dates, switch teams on or off. */
export default async function EditCompetitionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentUser();
  if (!me) redirect("/");
  const comp = await prisma.competition.findUnique({ where: { id }, include: { _count: { select: { members: true } } } });
  if (!comp) notFound();
  if (!(await canManage(comp, me.id))) redirect("/compete");

  return (
    <>
      <header className="page-head">
        <Link href="/compete" className="link-btn">
          Back to competitions
        </Link>
        <h1 style={{ marginTop: 8 }}>Manage</h1>
        <p className="sub">
          Code {comp.code} · {comp._count.members} {comp._count.members === 1 ? "person" : "people"}
        </p>
      </header>
      <EditCompetitionForm id={comp.id} name={comp.name} startDate={comp.startDate} endDate={comp.endDate} teamsOn={comp.teamsOn} />
      {comp.teamsOn ? (
        <form action={manageTeams.bind(null, comp.id)} style={{ marginTop: 12 }}>
          <button className="btn big">Teams</button>
        </form>
      ) : null}
    </>
  );
}

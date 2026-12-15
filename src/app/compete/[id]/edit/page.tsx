import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { canManage } from "@/lib/competitions";
import { DeleteButton, EditCompetitionForm } from "@/components/CompeteForms";
import Icon from "@/components/Icon";
import { deleteCompetition, manageTeams } from "../../../compete-actions";

/** Organiser: rename, change dates, switch teams on or off, or delete the competition. */
export default async function EditCompetitionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentUser();
  if (!me) redirect("/");
  const comp = await prisma.competition.findUnique({
    where: { id },
    include: { _count: { select: { members: true } } },
  });
  if (!comp) notFound();
  if (!(await canManage(comp, me.id))) redirect("/");
  const n = comp._count.members;
  const people = `${n} ${n === 1 ? "person" : "people"}`;

  return (
    <>
      <header className="page-head">
        <Link href="/" className="link-btn back-link">
          <Icon name="chevron-left" size={16} />
          Board
        </Link>
        <h1 style={{ marginTop: 8 }}>Manage {comp.name}</h1>
        <p className="sub">
          Code {comp.code} · {people}
        </p>
      </header>
      <EditCompetitionForm id={comp.id} name={comp.name} startDate={comp.startDate} endDate={comp.endDate} teamsOn={comp.teamsOn} />
      {comp.teamsOn ? (
        <form action={manageTeams.bind(null, comp.id)} style={{ marginTop: 12 }}>
          <button className="btn big">Teams</button>
        </form>
      ) : null}

      <details className="card danger-zone">
        <summary>Delete this competition</summary>
        <p className="sub">
          {comp.name} and its teams will be gone{n > 1 ? ` for all ${people} in it` : ""}, and code {comp.code} stops working. Workouts and steps stay in
          the app and still count in other competitions.
        </p>
        <form action={deleteCompetition.bind(null, comp.id)}>
          <DeleteButton confirm={`Delete ${comp.name}${n > 1 ? ` for all ${people}` : ""}? This can't be undone.`}>Delete {comp.name}</DeleteButton>
        </form>
      </details>
    </>
  );
}

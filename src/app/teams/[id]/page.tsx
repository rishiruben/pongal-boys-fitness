import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { canManage } from "@/lib/competitions";
import { EditTeamForm } from "@/components/TeamForms";
import { deleteTeam } from "../../team-actions";

export default async function EditTeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentUser();
  if (!me) redirect("/");
  const team = await prisma.team.findUnique({ where: { id }, include: { competition: true, _count: { select: { members: true } } } });
  if (!team) notFound();
  if (!(await canManage(team.competition, me.id))) redirect("/");
  const others = await prisma.team.findMany({ where: { competitionId: team.competitionId, NOT: { id } }, select: { color: true } });
  const people = team._count.members;

  return (
    <>
      <header className="page-head">
        <Link href="/teams" className="link-btn">
          Back to teams
        </Link>
        <h1 style={{ marginTop: 8 }}>Edit team</h1>
        <p className="sub">{team.competition.name}</p>
      </header>

      <section className="card">
        <EditTeamForm teamId={team.id} name={team.name} color={team.color} taken={others.map((o) => o.color)} />
      </section>

      <section className="card">
        <details>
          <summary>
            <h2>Delete team</h2>
          </summary>
          <p className="sub">
            {people
              ? `Its ${people} ${people === 1 ? "person moves" : "people move"} to “Not on a team”. Their points stay with them.`
              : "Nobody is on this team."}
          </p>
          <form action={deleteTeam.bind(null, team.id)}>
            <button className="btn danger">Delete {team.name}</button>
          </form>
        </details>
      </section>
    </>
  );
}

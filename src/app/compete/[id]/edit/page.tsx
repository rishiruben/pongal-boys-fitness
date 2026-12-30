import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { canManage } from "@/lib/competitions";
import { doubledIn } from "@/lib/double-points";
import Avatar from "@/components/Avatar";
import { DeleteButton, DoublePointsForm, EditCompetitionForm } from "@/components/CompeteForms";
import Icon from "@/components/Icon";
import { deleteCompetition, manageTeams, stopDouble } from "../../../compete-actions";

/** Organiser: rename, change dates, switch teams on or off, give someone double points, or delete the competition. */
export default async function EditCompetitionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentUser();
  if (!me) redirect("/");
  const comp = await prisma.competition.findUnique({
    where: { id },
    include: { members: { orderBy: { joinedAt: "asc" }, select: { user: { select: { id: true, name: true } } } } },
  });
  if (!comp) notFound();
  if (!(await canManage(comp, me.id))) redirect("/");
  const members = comp.members.map((m, index) => ({ ...m.user, index }));
  const doubled = await doubledIn(comp.id);
  const others = members.filter((m) => !doubled.has(m.id));
  const n = members.length;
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

      <section className="card" style={{ marginTop: 24 }}>
        <h2>Double points</h2>
        <p className="sub">Steps and workouts count twice for this person, on every day of this competition.</p>
        {doubled.size ? (
          <ul className="members-list">
            {members
              .filter((m) => doubled.has(m.id))
              .map((m) => (
                <li key={m.id}>
                  <Avatar name={m.name} index={m.index} />
                  <span className="who">
                    <span className="name">{m.name}</span>
                    <span className="meta">{doubled.get(m.id)}</span>
                  </span>
                  <form action={stopDouble.bind(null, comp.id, m.id)}>
                    <button className="btn small">Turn off</button>
                  </form>
                </li>
              ))}
          </ul>
        ) : null}
        {others.length ? <DoublePointsForm id={comp.id} people={others.map(({ id, name }) => ({ id, name }))} /> : null}
      </section>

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

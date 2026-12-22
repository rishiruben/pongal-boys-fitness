import Link from "next/link";
import { redirect } from "next/navigation";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { codeTriesLeft, findOpenByCode, recordWrongCode } from "@/lib/competitions";
import { isCode, rangeLabel } from "@/lib/competition-core";
import { daysBetween } from "@/lib/time";
import Avatar from "@/components/Avatar";
import Icon from "@/components/Icon";
import { joinCompetition, openCompetition } from "../../../compete-actions";

/** Preview of the competition a code belongs to, before joining. */
export default async function JoinByCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const me = await currentUser();
  if (!me) redirect("/");

  const back = (
    <Link href="/" className="link-btn">
      Back to the Board
    </Link>
  );
  if (!isCode(code) || !codeTriesLeft(me.id)) {
    return (
      <>
        <header className="page-head">
          {back}
          <h1 style={{ marginTop: 8 }}>{isCode(code) ? "Too many tries" : "That isn't a code"}</h1>
          <p className="sub">{isCode(code) ? "Too many wrong codes. Try again in an hour." : "Codes are 4 numbers."}</p>
        </header>
      </>
    );
  }
  const comp = await findOpenByCode(code);
  if (!comp) {
    recordWrongCode(me.id);
    return (
      <header className="page-head">
        {back}
        <h1 style={{ marginTop: 8 }}>No competition with that code</h1>
        <p className="sub">Check the code with whoever shared it. Finished competitions can&apos;t be joined.</p>
      </header>
    );
  }

  const [members, teamCount, organiser, mine] = await Promise.all([
    prisma.membership.findMany({ where: { competitionId: comp.id }, include: { user: { select: { id: true, name: true } } }, orderBy: { joinedAt: "asc" } }),
    prisma.team.count({ where: { competitionId: comp.id } }),
    comp.createdById ? prisma.user.findUnique({ where: { id: comp.createdById }, select: { name: true } }) : null,
    prisma.membership.findUnique({ where: { competitionId_userId: { competitionId: comp.id, userId: me.id } } }),
  ]);
  const days = daysBetween(comp.startDate, comp.endDate) + 1;
  const names = members.map((m) => m.user.name);

  return (
    <div className="reveal">
      <header className="page-head">
        {back}
        <h1 style={{ marginTop: 8 }}>Join a competition</h1>
      </header>

      <div className="code-tiles small" aria-label={`Code ${code.split("").join(" ")}`}>
        {code.split("").map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <section className="card join-preview">
        <div className="card-head" style={{ justifyContent: "flex-start" }}>
          <span className="kind-tile" aria-hidden>
            <Icon name="trophy" size={22} />
          </span>
          <div>
            <h2>{comp.name}</h2>
            {organiser ? <p className="fine">Organised by {organiser.name}</p> : null}
          </div>
        </div>
        <ul className="join-facts">
          <li>
            <Icon name="calendar" size={18} />
            {rangeLabel(comp)} · {days} {days === 1 ? "day" : "days"}
          </li>
          <li>
            <Icon name="users" size={18} />
            {members.length} {members.length === 1 ? "person" : "people"}
            {comp.teamsOn && teamCount ? ` in ${teamCount} ${teamCount === 1 ? "team" : "teams"}` : comp.teamsOn ? " · teams coming" : ""}
          </li>
        </ul>
        {names.length ? (
          <div className="join-people">
            <span className="stack-avatars" aria-hidden>
              {members.slice(0, 5).map((m, i) => (
                <Avatar key={m.user.id} name={m.user.name} index={i} small />
              ))}
            </span>
            <span className="fine">{names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ")}</span>
          </div>
        ) : null}
      </section>

      {mine ? (
        <form action={openCompetition.bind(null, comp.id)} className="stack">
          <p className="sub center">You&apos;re already in this one.</p>
          <button className="btn primary big">Open it</button>
        </form>
      ) : (
        <form action={joinCompetition.bind(null, code)}>
          <button className="btn primary big">Join competition</button>
        </form>
      )}
    </div>
  );
}

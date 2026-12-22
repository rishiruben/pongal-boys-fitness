import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { loadBoard } from "@/lib/board";
import { teamClass } from "@/lib/teams";
import { ordinal } from "@/lib/format";
import Avatar from "@/components/Avatar";
import { currentMembership } from "@/lib/competitions";
import { PickTeamForm, type PickOption } from "@/components/TeamForms";

export default async function PickTeamPage() {
  const me = await currentUser();
  if (!me) redirect("/");
  const cur = await currentMembership(me);
  if (!cur) redirect("/");
  if (cur.teamId || !cur.competition.teamsOn) redirect("/");
  const b = await loadBoard({ competition: cur.competition, viewerTz: me.timezone, feedLimit: 0 });
  if (!b.teams.length) redirect("/");
  const organiser = b.people.find((p) => p.id === cur.competition.createdById)?.name;
  const started = b.teams.some((t) => t.total > 0);

  const options: PickOption[] = b.teams.map((t) => {
    const n = t.members.length;
    const size = n === 0 ? "Nobody yet" : `${n} ${n === 1 ? "person" : "people"}`;
    return {
      id: t.id,
      name: t.name,
      colorClass: teamClass(t.color),
      detail: started && n ? `${size} · ${ordinal(t.rank)} place` : size,
      people: t.members.map((m) => ({ id: m.id, name: m.name })),
      avatars: (
        <span className="stack-avatars">
          {t.members.slice(0, 5).map((m) => (
            <Avatar key={m.id} name={m.name} index={m.index} small />
          ))}
        </span>
      ),
    };
  });

  return (
    <>
      <header className="page-head">
        <Link href="/" className="link-btn">
          Back to the Board
        </Link>
        <h1 style={{ marginTop: 8 }}>Pick your team</h1>
        <p className="fine" style={{ marginTop: 4 }}>{cur.competition.name}</p>
        <p className="sub">
          Your points count for the team you pick. {organiser ? `${organiser}, the organiser,` : "The organiser"} can move you later.
        </p>
      </header>
      <PickTeamForm competitionId={cur.competition.id} options={options} />
    </>
  );
}

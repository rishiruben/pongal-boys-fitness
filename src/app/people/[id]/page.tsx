import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { loadBoard, personActivities } from "@/lib/board";
import { getKind } from "@/lib/activities";
import { earned, workoutAmount } from "@/lib/format";
import { isCounted } from "@/lib/scoring";
import { teamClass } from "@/lib/teams";
import { relativeDay } from "@/lib/time";
import { personTone } from "@/lib/tones";
import ActivityBars from "@/components/ActivityBars";
import PlayerCard from "@/components/PlayerCard";
import { currentMembership } from "@/lib/competitions";
import Icon, { KindIcon } from "@/components/Icon";
import { CheerButton } from "@/components/QuickToggles";

/** Someone else's page, opened from the leaderboard. Your own page is /me. */
export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentUser();
  if (!me) redirect("/");
  if (id === me.id) redirect("/me");

  const cur = await currentMembership(me);
  if (!cur) redirect("/");
  const b = await loadBoard({ competition: cur.competition, viewerTz: me.timezone, feedLimit: 0 });
  const p = b.people.find((x) => x.id === id);
  if (!p) notFound();
  const { startDate, endDate } = b.competition;

  const scored = await personActivities(id, 1000, cur.competition);
  const counted = scored.filter((s) => isCounted(s) && s.activity.localDate >= startDate && s.activity.localDate <= endDate);
  const recent = counted.slice(0, 40);
  const cheers = recent.length
    ? await prisma.cheer.findMany({ where: { activityId: { in: recent.map((s) => s.activity.id) } }, select: { activityId: true, fromUserId: true } })
    : [];
  const team = b.competition.teamsOn ? b.teams.find((t) => t.id === p.teamId) : undefined;
  const tone = team ? teamClass(team.color) : personTone(p.index);

  return (
    <div className="reveal">
      <Link href="/" className="link-btn back-link">
        <Icon name="chevron-left" size={18} />
        Board
      </Link>

      <PlayerCard board={b} id={id} viewerId={me.id} workouts={counted.length} />

      <ActivityBars tone={tone} counted={counted} days={b.days.get(id)} from={startDate} to={endDate} />

      <section className="card">
        <h2>Workouts</h2>
        {recent.length === 0 ? (
          <p className="empty">No workouts yet.</p>
        ) : (
          <ul className="feed">
            {recent.map((s) => {
              const a = s.activity;
              const kind = getKind(a.type);
              const label = a.title && a.title !== kind.label ? a.title : kind.label;
              const mine = cheers.filter((c) => c.activityId === a.id);
              const cheered = mine.some((c) => c.fromUserId === me.id);
              return (
                <li key={a.id} className={tone}>
                  <KindIcon kind={kind.key} />
                  <div className="feed-body">
                    <p className="feed-title">
                      <strong>{label}</strong>
                      <span className="when">{relativeDay(a.localDate, b.today)}</span>
                    </p>
                    <p>{workoutAmount(kind, a.distanceM, a.durationSec)}</p>
                  </div>
                  <div className="feed-side">
                    <span className={s.inSteps ? "pts soft" : "pts"}>{earned(s)}</span>
                    <CheerButton activityId={a.id} cheered={cheered} count={mine.length} name={p.name} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

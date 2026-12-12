import { redirect } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { currentUser } from "@/lib/session";
import prisma from "@/lib/db";
import { JoinForm } from "@/components/forms";
import { formatDay } from "@/lib/time";

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const me = await currentUser();
  if (me) redirect("/");
  const s = await getSettings();
  const members = await prisma.user.findMany({ select: { emoji: true, name: true }, orderBy: { createdAt: "asc" } });
  if (code !== s.joinCode) {
    return (
      <section className="welcome">
        <div className="welcome-badge" aria-hidden>
          🔗
        </div>
        <h1>This invite link has expired</h1>
        <p className="lead">Ask someone in the group to share a fresh one from the app.</p>
      </section>
    );
  }
  return (
    <section className="welcome">
      <div className="welcome-badge" aria-hidden>
        🏆
      </div>
      <h1>{s.name}</h1>
      <p className="lead">
        {formatDay(s.startDate)} to {formatDay(s.endDate)}. Steps and workouts earn points, synced from your phone or Strava.
      </p>
      {members.length ? (
        <p className="members">
          {members.slice(0, 12).map((m) => m.emoji).join(" ")} {members.length} {members.length === 1 ? "person has" : "people have"} joined
        </p>
      ) : null}
      <div className="card">
        <JoinForm code={code} />
      </div>
    </section>
  );
}

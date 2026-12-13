import { redirect } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { currentUser } from "@/lib/session";
import prisma from "@/lib/db";
import { JoinForm } from "@/components/forms";
import Avatar from "@/components/Avatar";
import Art from "@/components/Art";
import { formatDay } from "@/lib/time";

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const me = await currentUser();
  if (me) redirect("/");
  const s = await getSettings();
  const members = await prisma.user.findMany({ select: { id: true, name: true }, orderBy: { createdAt: "asc" } });
  if (code !== s.joinCode) {
    return (
      <section className="welcome">
        <h1>This invite link no longer works</h1>
        <p className="lead">Ask someone in the group to share the current link from the app.</p>
      </section>
    );
  }
  return (
    <section className="welcome">
      <Art name="hero" />
      <h1>{s.name}</h1>
      <p className="lead">
        {formatDay(s.startDate)} to {formatDay(s.endDate)}. Steps and workouts earn points, synced from your phone or Strava.
      </p>
      {members.length ? (
        <div className="members">
          <span className="stack-avatars" aria-hidden>
            {members.slice(0, 6).map((m) => (
              <Avatar key={m.id} name={m.name} />
            ))}
          </span>
          <span className="sub">
            {members.length === 1 ? `${members[0].name} has joined` : `${members.length} people have joined`}
          </span>
        </div>
      ) : null}
      <div className="card">
        <JoinForm code={code} />
      </div>
    </section>
  );
}

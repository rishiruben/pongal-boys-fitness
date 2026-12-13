import { NextResponse } from "next/server";
import { loadBoard } from "@/lib/board";
import { currentUser } from "@/lib/session";
import { currentMembership } from "@/lib/competitions";

/** JSON leaderboard for the competition the signed-in person is viewing. */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });
  const cur = await currentMembership(user);
  if (!cur) return NextResponse.json({ ok: true, competition: null, people: [] });
  const b = await loadBoard({ competition: cur.competition, viewerTz: user.timezone, feedLimit: 0 });
  return NextResponse.json({
    ok: true,
    competition: { id: b.competition.id, name: b.competition.name },
    today: b.today,
    people: b.people.map(({ id, name, emoji, week, total, today, streak }) => ({ id, name, emoji, week, total, today, streak })),
  });
}

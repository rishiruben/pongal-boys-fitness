import { NextResponse } from "next/server";
import { loadBoard } from "@/lib/board";
import { currentUser } from "@/lib/session";

/** JSON leaderboard for the signed-in group (used by the auto-refresh on the home screen). */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });
  const b = await loadBoard({ feedLimit: 0 });
  return NextResponse.json({
    ok: true,
    today: b.today,
    people: b.people.map(({ id, name, emoji, week, total, today, streak }) => ({ id, name, emoji, week, total, today, streak })),
  });
}

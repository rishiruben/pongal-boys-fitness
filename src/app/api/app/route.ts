import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";

/**
 * The Android app asks this once someone is signed in: who is it, and where do their steps go?
 * That is how one sign-in also sets up sync. It answers with a path, so the app can only ever
 * send health data to the address the person signed in to.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  const me = await currentUser();
  if (!me) return NextResponse.json({ ok: false, error: "Not signed in" }, { status: 401, headers });
  return NextResponse.json({ ok: true, name: me.name, syncPath: `/api/ingest/${me.syncToken}` }, { headers });
}

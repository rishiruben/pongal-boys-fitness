import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/session";
import { authorizeUrl, stravaCreds } from "@/lib/strava";

export async function GET(req: NextRequest) {
  const user = await currentUser();
  const back = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } });
  if (!user) return back("/");
  const creds = await stravaCreds();
  if (!creds) return back("/sync?strava=not-configured");
  return NextResponse.redirect(authorizeUrl(req.nextUrl.origin, user.id, creds.clientId));
}

import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/session";
import { authorizeUrl, stravaCreds } from "@/lib/strava";
import { stravaState } from "@/lib/strava-state";
import { appVersion } from "@/lib/android-app";

export async function GET(req: NextRequest) {
  const user = await currentUser();
  const back = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } });
  if (!user) return back("/");
  const creds = await stravaCreds();
  if (!creds) return back("/sync?strava=not-configured");
  const state = stravaState(user.loginToken, appVersion(req.headers.get("user-agent")) !== null);
  return NextResponse.redirect(authorizeUrl(req.nextUrl.origin, state, creds.clientId));
}

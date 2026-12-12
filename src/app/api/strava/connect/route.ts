import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/session";
import { authorizeUrl, publicBaseUrl, stravaCreds } from "@/lib/strava";

export async function GET(req: NextRequest) {
  const user = await currentUser();
  const base = publicBaseUrl(req.nextUrl.origin);
  if (!user) return NextResponse.redirect(`${base}/`);
  const creds = await stravaCreds();
  if (!creds) return NextResponse.redirect(`${base}/sync?strava=not-configured`);
  return NextResponse.redirect(authorizeUrl(req.nextUrl.origin, user.id, creds.clientId));
}

import { NextResponse, type NextRequest } from "next/server";
import prisma from "@/lib/db";
import { currentUser } from "@/lib/session";
import { backfill, exchangeCode, publicBaseUrl } from "@/lib/strava";
import { logSync } from "@/lib/ingest";

export async function GET(req: NextRequest) {
  const base = publicBaseUrl(req.nextUrl.origin);
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");
  const scope = req.nextUrl.searchParams.get("scope") ?? "";
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${base}/`);
  if (error || !code) return NextResponse.redirect(`${base}/sync?strava=cancelled`);
  // The connect route sends the person's id as OAuth state; anything else is a forged callback.
  if (req.nextUrl.searchParams.get("state") !== String(user.id)) return NextResponse.redirect(`${base}/sync?strava=failed`);
  if (!scope.includes("activity:read")) return NextResponse.redirect(`${base}/sync?strava=need-activity-scope`);

  try {
    const t = await exchangeCode(code);
    const athleteId = t.athlete ? String(t.athlete.id) : null;
    if (athleteId) {
      // One Strava account can only be linked to one person.
      await prisma.user.updateMany({ where: { stravaAthleteId: athleteId, NOT: { id: user.id } }, data: { stravaAthleteId: null, stravaAccessToken: null, stravaRefreshToken: null } });
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { stravaAthleteId: athleteId, stravaAccessToken: t.access_token, stravaRefreshToken: t.refresh_token, stravaExpiresAt: t.expires_at },
    });
    await backfill(user.id).catch((e) => logSync(user.id, "strava", false, `Connected, but the first import failed: ${(e as Error).message}`));
    return NextResponse.redirect(`${base}/sync?strava=connected`);
  } catch (e) {
    const msg = (e as Error).message;
    await logSync(user.id, "strava", false, msg);
    // Strava apps in "Single Player Mode" reject everyone except the app owner.
    const limited = /limit|capacity|403/i.test(msg);
    return NextResponse.redirect(`${base}/sync?strava=${limited ? "capacity" : "failed"}`);
  }
}

import { NextResponse, type NextRequest } from "next/server";
import prisma from "@/lib/db";
import { startSession } from "@/lib/session";
import { publicBaseUrl } from "@/lib/strava";

/** Personal sign-in link: opens the app as this person on any device. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const base = publicBaseUrl(req.nextUrl.origin);
  const user = await prisma.user.findUnique({ where: { loginToken: token } });
  if (!user) return NextResponse.redirect(`${base}/?signin=invalid`);
  await startSession(user.loginToken);
  return NextResponse.redirect(`${base}/`);
}

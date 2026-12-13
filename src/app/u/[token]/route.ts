import { NextResponse, type NextRequest } from "next/server";
import prisma from "@/lib/db";
import { startSession } from "@/lib/session";

/** Relative redirect: stay on whichever address the person opened (public URL, Tailscale or LAN). */
function goTo(path: string) {
  return new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
}

/** Personal sign-in link: opens the app as this person on any device. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const user = await prisma.user.findUnique({ where: { loginToken: token } });
  if (!user) return goTo("/?signin=invalid");
  await startSession(user.loginToken);
  return goTo("/");
}

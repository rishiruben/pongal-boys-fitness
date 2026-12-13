import { cookies, headers } from "next/headers";
import prisma from "./db";

export const SESSION_COOKIE = "pbf_session";
const ONE_YEAR = 60 * 60 * 24 * 365;

export async function currentUser() {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (!t) return null;
  return prisma.user.findUnique({ where: { loginToken: t } });
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) throw new Error("Not signed in");
  return user;
}

/** Secure cookies only when this request really arrived over https (Funnel), so LAN/Tailscale http still works. */
async function overHttps(): Promise<boolean> {
  const h = await headers();
  return (h.get("x-forwarded-proto") ?? "").split(",")[0].trim() === "https";
}

export async function startSession(loginToken: string) {
  const jar = await cookies();
  const secure = await overHttps();
  jar.set(SESSION_COOKIE, loginToken, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: ONE_YEAR,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

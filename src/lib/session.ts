import { cookies } from "next/headers";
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

export async function startSession(loginToken: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, loginToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && (process.env.PUBLIC_BASE_URL ?? "").startsWith("https://"),
    path: "/",
    maxAge: ONE_YEAR,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

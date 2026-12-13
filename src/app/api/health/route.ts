import { NextResponse } from "next/server";
import prisma from "@/lib/db";

export async function GET() {
  await prisma.user.count(); // proves the database answers, without telling the internet how many people joined
  return NextResponse.json({ ok: true });
}

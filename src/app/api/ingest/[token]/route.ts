import { NextResponse, type NextRequest } from "next/server";
import prisma from "@/lib/db";
import { parsePayload } from "@/lib/ingest-parse";
import { applyParsed, logSync } from "@/lib/ingest";

/**
 * Personal sync URL. Phone bridge apps POST health data here:
 *   HC Webhook (Android), Health Webhook (iOS), Health Auto Export (iOS), or an iOS Shortcut.
 * The token in the path identifies the person, so no headers are needed.
 */
async function userFor(token: string) {
  if (!token || token.length < 10) return null;
  return prisma.user.findUnique({ where: { syncToken: token } });
}

/** "8,421" or "8421 steps" → { steps: 8421 }; anything else → null. */
function bareSteps(text: string | null): { steps: number } | null {
  const m = text?.trim().match(/^([\d.,\s]+)(\s*steps?|\s*count)?$/i);
  if (!m) return null;
  const n = Number(m[1].replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? { steps: n } : null;
}

async function ingest(user: NonNullable<Awaited<ReturnType<typeof userFor>>>, body: unknown) {
  const parsed = parsePayload(body, user.timezone);
  if (parsed.format === "unknown") {
    await logSync(user.id, "phone", false, parsed.warnings.join(" "));
    return NextResponse.json({ ok: false, error: parsed.warnings.join(" ") }, { status: 422 });
  }
  const summary = await applyParsed(user.id, parsed, user.timezone);
  const label = parsed.source === "android" ? "Health Connect" : "Apple Health";
  const parts = [] as string[];
  if (summary.workouts) parts.push(`${summary.workouts} workout${summary.workouts === 1 ? "" : "s"}`);
  if (parsed.steps.length === 1) parts.push(`${parsed.steps[0].count.toLocaleString("en-US")} steps`);
  else if (summary.stepRecords) parts.push("steps");
  await logSync(user.id, parsed.source, true, parts.length ? `${label}: ${parts.join(" + ")}` : `${label}: connected (nothing new)`);
  return NextResponse.json({ ok: true, format: parsed.format, ...summary, warnings: parsed.warnings });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const user = await userFor(token);
  if (!user) return NextResponse.json({ ok: false, error: "Unknown sync link. Copy it again from the app's Sync page." }, { status: 404 });

  const text = await req.text();
  if (text.length > 5_000_000) return NextResponse.json({ ok: false, error: "Payload too large" }, { status: 413 });
  const fromQuery = bareSteps(req.nextUrl.searchParams.get("steps"));
  if (fromQuery && !text.trim()) return ingest(user, fromQuery);
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    const plain = bareSteps(text);
    if (plain) return ingest(user, plain);
    await logSync(user.id, "phone", false, "Received data that was not JSON");
    return NextResponse.json({ ok: false, error: "Body must be JSON" }, { status: 400 });
  }
  if (typeof body === "number" || typeof body === "string") {
    const plain = bareSteps(String(body));
    if (plain) return ingest(user, plain);
  }
  return ingest(user, body);
}

/**
 * Opening the sync link in a browser shows a friendly check instead of an error.
 * `?steps=8421` also works here, for the simplest possible iPhone Shortcut.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const user = await userFor(token);
  if (!user) return NextResponse.json({ ok: false, error: "Unknown sync link" }, { status: 404 });
  const q = bareSteps(req.nextUrl.searchParams.get("steps"));
  if (q) return ingest(user, q);
  return NextResponse.json({ ok: true, name: user.name, message: `This is ${user.name}'s sync link. Paste it into your phone's health sync app — don't share it.` });
}

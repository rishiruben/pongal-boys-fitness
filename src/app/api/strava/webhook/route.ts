import { NextResponse, type NextRequest, after } from "next/server";
import { handleWebhookEvent, type WebhookEvent } from "@/lib/strava";

/** Strava subscription validation (GET hub.challenge echo). */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const expected = process.env.STRAVA_VERIFY_TOKEN || "pongal";
  if (p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === expected) {
    return NextResponse.json({ "hub.challenge": p.get("hub.challenge") });
  }
  return NextResponse.json({ ok: false }, { status: 403 });
}

/** Strava requires a 200 within 2 seconds, so the work happens after the response. */
export async function POST(req: NextRequest) {
  let ev: WebhookEvent | null = null;
  try {
    ev = (await req.json()) as WebhookEvent;
  } catch {
    return NextResponse.json({ ok: true });
  }
  if (ev && ev.object_type) {
    const event = ev;
    after(async () => {
      try {
        await handleWebhookEvent(event);
      } catch (e) {
        console.error("strava webhook event failed", (e as Error).message);
      }
    });
  }
  return NextResponse.json({ ok: true });
}

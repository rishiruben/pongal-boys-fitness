import { cookies, headers } from "next/headers";

/** Per-device choices, kept in cookies so the server renders the right page with no flash. */
export const MODE_COOKIE = "pbf_mode";
const VIEW_COOKIE = "pbf_view";

export const MODES = [
  { key: "auto", label: "Auto" },
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
] as const;

export type Mode = (typeof MODES)[number]["key"];

/** Page background per scheme; keep in sync with --bg in globals.css. */
export const PAGE_BG = { light: "#ffffff", dark: "#0f1014" } as const;

export function isMode(v: unknown): v is Mode {
  return MODES.some((m) => m.key === v);
}

export async function getMode(): Promise<Mode> {
  const v = (await cookies()).get(MODE_COOKIE)?.value;
  return isMode(v) ? v : "auto";
}

async function saveChoice(name: string, value: string) {
  const proto = ((await headers()).get("x-forwarded-proto") ?? "").split(",")[0].trim();
  (await cookies()).set(name, value, { httpOnly: true, sameSite: "lax", secure: proto === "https", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

export async function saveMode(mode: Mode) {
  if (mode === "auto") (await cookies()).delete(MODE_COOKIE);
  else await saveChoice(MODE_COOKIE, mode);
}

/** How the Board shows the race: as a running track, or as everyone's points day by day. */
export type RaceView = "track" | "season";

export function isRaceView(v: unknown): v is RaceView {
  return v === "track" || v === "season";
}

export async function getRaceView(): Promise<RaceView> {
  const v = (await cookies()).get(VIEW_COOKIE)?.value;
  return isRaceView(v) ? v : "track";
}

export const saveRaceView = (view: RaceView) => saveChoice(VIEW_COOKIE, view);

import { cookies, headers } from "next/headers";

/** Per-device light/dark choice, kept in a cookie so the server renders the right colours with no flash. */
export const MODE_COOKIE = "pbf_mode";

export const MODES = [
  { key: "auto", label: "Auto" },
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
] as const;

export type Mode = (typeof MODES)[number]["key"];

/** Page background per scheme; keep in sync with --bg in globals.css. */
export const PAGE_BG = { light: "#f5f5f6", dark: "#111113" } as const;

export function isMode(v: unknown): v is Mode {
  return MODES.some((m) => m.key === v);
}

export async function getMode(): Promise<Mode> {
  const v = (await cookies()).get(MODE_COOKIE)?.value;
  return isMode(v) ? v : "auto";
}

export async function saveMode(mode: Mode) {
  const jar = await cookies();
  if (mode === "auto") {
    jar.delete(MODE_COOKIE);
    return;
  }
  const proto = ((await headers()).get("x-forwarded-proto") ?? "").split(",")[0].trim();
  jar.set(MODE_COOKIE, mode, { httpOnly: true, sameSite: "lax", secure: proto === "https", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

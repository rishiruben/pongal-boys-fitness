import { randomBytes } from "node:crypto";
import prisma from "./db";
import { DEFAULT_THEME, isTheme, type ThemeKey } from "./themes";

export interface ChallengeSettings {
  name: string;
  tagline: string;
  /** First day (YYYY-MM-DD) that counts. */
  startDate: string;
  /** Last day (YYYY-MM-DD) that counts. */
  endDate: string;
  /** Timezone used for "today" on shared screens and for new members' default. */
  timezone: string;
  /** Optional food journal; off by default. */
  foodEnabled: boolean;
  /** Secret in the invite link (/join/<code>). */
  joinCode: string;
  /** Member who can change these settings (the first person to join). */
  adminUserId: string | null;
  /** iCloud link to the shared "Show Up Sync" Shortcut (set by the organiser once it exists). */
  iosShortcutUrl: string;
  /** Accent colour for everyone (see lib/themes.ts). */
  theme: ThemeKey;
}

export const DEFAULTS: Omit<ChallengeSettings, "joinCode"> = {
  name: process.env.CHALLENGE_NAME || "Pongal Boys Fitness",
  tagline: "",
  startDate: process.env.CHALLENGE_START || "2026-12-13",
  endDate: process.env.CHALLENGE_END || "2027-01-14",
  timezone: process.env.CHALLENGE_TZ || "America/New_York",
  foodEnabled: false,
  adminUserId: null,
  iosShortcutUrl: process.env.IOS_SHORTCUT_URL || "",
  theme: DEFAULT_THEME,
};

export function token(bytes = 16): string {
  return randomBytes(bytes).toString("base64url");
}

export async function getSettings(): Promise<ChallengeSettings> {
  const rows = await prisma.setting.findMany();
  const map = new Map(rows.map((r) => [r.key, r.value]));
  let joinCode = map.get("joinCode");
  if (!joinCode) {
    joinCode = process.env.JOIN_CODE || token(6).replace(/[-_]/g, "x");
    await prisma.setting.upsert({ where: { key: "joinCode" }, create: { key: "joinCode", value: joinCode }, update: {} });
  }
  return {
    name: map.get("name") || DEFAULTS.name,
    tagline: map.get("tagline") ?? DEFAULTS.tagline,
    startDate: map.get("startDate") || DEFAULTS.startDate,
    endDate: map.get("endDate") || DEFAULTS.endDate,
    timezone: map.get("timezone") || DEFAULTS.timezone,
    foodEnabled: (map.get("foodEnabled") ?? String(DEFAULTS.foodEnabled)) === "true",
    joinCode,
    adminUserId: map.get("adminUserId") || null,
    iosShortcutUrl: map.get("iosShortcutUrl") || DEFAULTS.iosShortcutUrl,
    theme: isTheme(map.get("theme")) ? (map.get("theme") as ThemeKey) : DEFAULTS.theme,
  };
}

export async function saveSettings(patch: Partial<Record<keyof ChallengeSettings, string | boolean | null>>) {
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const v = value === null ? "" : String(value);
    await prisma.setting.upsert({ where: { key }, create: { key, value: v }, update: { value: v } });
  }
}

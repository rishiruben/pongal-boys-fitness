/**
 * Add a person from the server (e.g. the organiser before the invite goes out).
 * Usage: npx tsx scripts/add-person.ts "Rishi" "🦁" [--admin]
 * Prints their personal sign-in link.
 */
import "dotenv/config";
import prisma from "../src/lib/db";
import { getSettings, saveSettings, token } from "../src/lib/settings";

async function main() {
  const [name, emoji = "💪", flag] = process.argv.slice(2);
  if (!name) throw new Error('Usage: add-person.ts "Name" "🦁" [--admin]');
  const s = await getSettings();
  let user = await prisma.user.findFirst({ where: { name } });
  if (!user) user = await prisma.user.create({ data: { name, emoji, timezone: s.timezone, loginToken: token(18), syncToken: token(18) } });
  if (flag === "--admin" || !s.adminUserId) await saveSettings({ adminUserId: user.id });
  const base = (process.env.PUBLIC_BASE_URL || "http://localhost:8050").replace(/\/$/, "");
  console.log(`${user.name}: ${base}/u/${user.loginToken}`);
  console.log(`Invite: ${base}/join/${(await getSettings()).joinCode}`);
}

main().then(() => process.exit(0));

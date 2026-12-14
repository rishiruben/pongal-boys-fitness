/**
 * Fill a THROWAWAY database with demo people and workouts for screenshots and QA.
 * Usage: DATABASE_URL=file:./data/qa.db npx tsx scripts/seed-demo.ts
 * Refuses to run against data/pongal.db.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import prisma from "../src/lib/db";
import { addDays, localDate } from "../src/lib/time";

const url = process.env.DATABASE_URL ?? "";
if (!url.includes("qa") && !url.includes("demo")) {
  console.error(`Refusing to seed ${url || "(no DATABASE_URL)"} — use a qa/demo database.`);
  process.exit(1);
}

const tok = () => randomBytes(18).toString("base64url");
const PEOPLE = [
  { name: "Rishi", emoji: "🦁" },
  { name: "Arjun", emoji: "🏃" },
  { name: "Karthik", emoji: "🚴" },
  { name: "Vikram", emoji: "🏋️" },
  { name: "Suresh", emoji: "🏏" },
  { name: "Pradeep", emoji: "🌶️" },
];

async function main() {
  await prisma.cheer.deleteMany();
  await prisma.syncEvent.deleteMany();
  await prisma.activity.deleteMany();
  await prisma.stepEntry.deleteMany();
  await prisma.meal.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.team.deleteMany();
  await prisma.competition.deleteMany();
  await prisma.user.deleteMany();
  await prisma.setting.deleteMany();

  const tz = "America/New_York";
  const today = localDate(new Date(), tz);
  const start = addDays(today, -9);
  await prisma.setting.createMany({
    data: [
      { key: "startDate", value: start },
      { key: "endDate", value: addDays(start, 32) },
      { key: "joinCode", value: "demo123" },
    ],
  });

  const users = [];
  for (const p of PEOPLE) {
    users.push(await prisma.user.create({ data: { ...p, timezone: tz, loginToken: tok(), syncToken: tok() } }));
  }
  await prisma.setting.create({ data: { key: "adminUserId", value: users[0].id } });

  // The live competition (code 4827) in two teams; Pradeep is left without one so the
  // "pick your team" flow can be tried. Plus a finished one so the Compete tab shows both lists.
  const live = await prisma.competition.create({
    data: { name: "Pongal Boys Fitness", startDate: start, endDate: addDays(start, 32), code: "4827", teamsOn: true, createdById: users[0].id },
  });
  await prisma.membership.createMany({ data: users.map((u) => ({ competitionId: live.id, userId: u.id })) });
  const teamPlan = [
    { name: "Kolam Kings", color: "cobalt", people: ["Rishi", "Arjun", "Vikram"] },
    { name: "Jaggery Gang", color: "tangerine", people: ["Karthik", "Suresh"] },
  ];
  for (const t of teamPlan) {
    const team = await prisma.team.create({ data: { name: t.name, color: t.color, competitionId: live.id } });
    const ids = users.filter((u) => t.people.includes(u.name)).map((u) => u.id);
    await prisma.membership.updateMany({ where: { competitionId: live.id, userId: { in: ids } }, data: { teamId: team.id } });
  }
  const past = await prisma.competition.create({
    data: { name: "Warm-up Weeks", startDate: addDays(today, -30), endDate: addDays(today, -1), code: "1196", teamsOn: false, createdById: users[1].id },
  });
  await prisma.membership.createMany({ data: users.slice(0, 4).map((u) => ({ competitionId: past.id, userId: u.id })) });

  // Deterministic pseudo-random
  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const plans: Record<string, { type: string; title: string; km?: [number, number]; min: [number, number]; src: string }[]> = {
    Rishi: [{ type: "run", title: "Morning Run", km: [4, 8], min: [25, 45], src: "strava" }, { type: "strength", title: "Gym", min: [35, 60], src: "apple" }],
    Arjun: [{ type: "run", title: "Easy run", km: [6, 12], min: [35, 70], src: "strava" }],
    Karthik: [{ type: "ride", title: "Commute ride", km: [12, 35], min: [35, 90], src: "strava" }],
    Vikram: [{ type: "strength", title: "Push day", min: [45, 75], src: "android" }, { type: "hiit", title: "HIIT", min: [15, 25], src: "android" }],
    Suresh: [{ type: "cricket", title: "Nets", min: [60, 120], src: "manual" }, { type: "walk", title: "Evening walk", km: [2, 5], min: [25, 60], src: "apple" }],
    Pradeep: [{ type: "yoga", title: "Yoga", min: [20, 45], src: "android" }],
  };

  for (const u of users) {
    const plan = plans[u.name];
    for (let d = 0; d <= 9; d++) {
      const date = addDays(start, d);
      // steps: phone source
      const steps = Math.round(3000 + rnd() * 11000);
      const sourceKey = u.name === "Vikram" || u.name === "Pradeep" ? "android:com.sec.android.app.shealth" : "apple:shortcut";
      if (!(u.name === "Pradeep" && d < 4)) {
        await prisma.stepEntry.create({ data: { userId: u.id, sourceKey, recordKey: `day:${date}`, localDate: date, count: steps } });
      }
      if (rnd() < 0.35) continue;
      const p = plan[Math.floor(rnd() * plan.length)];
      const minutes = p.min[0] + rnd() * (p.min[1] - p.min[0]);
      const km = p.km ? p.km[0] + rnd() * (p.km[1] - p.km[0]) : null;
      const hour = 6 + Math.floor(rnd() * 12);
      const startTime = new Date(`${date}T${String(hour + 5).padStart(2, "0")}:15:00Z`);
      const a = await prisma.activity.create({
        data: {
          userId: u.id,
          source: p.src,
          externalId: tok(),
          type: p.type,
          rawType: p.type,
          title: p.title,
          startTime,
          durationSec: Math.round(minutes * 60),
          distanceM: km ? km * 1000 : null,
          localDate: date,
        },
      });
      // Apple Watch runs also reach us via Apple Health: a duplicate that must count once.
      if (u.name === "Rishi" && p.src === "strava") {
        await prisma.activity.create({
          data: { userId: u.id, source: "apple", externalId: tok(), type: "run", rawType: "Outdoor Run", title: "Outdoor Run", startTime: new Date(startTime.getTime() + 15000), durationSec: Math.round(minutes * 60) - 10, distanceM: km ? km * 1000 + 40 : null, localDate: date },
        });
      }
      if (rnd() < 0.6) {
        const fan = users[Math.floor(rnd() * users.length)];
        if (fan.id !== u.id) await prisma.cheer.create({ data: { activityId: a.id, fromUserId: fan.id } });
      }
    }
    await prisma.syncEvent.create({ data: { userId: u.id, source: plan[0].src === "manual" ? "apple" : plan[0].src, ok: true, summary: "Demo sync" } });
  }
  // A one-off long ride to show the cap
  await prisma.activity.create({
    data: { userId: users[2].id, source: "strava", externalId: tok(), type: "ride", rawType: "Ride", title: "Century attempt", startTime: new Date(`${addDays(today, -1)}T13:00:00Z`), durationSec: 5 * 3600, distanceM: 160_000, localDate: addDays(today, -1) },
  });

  console.log("Seeded", users.length, "people. Sign-in links:");
  for (const u of users) console.log(`  ${u.name}: /u/${u.loginToken}`);
}

main().then(() => process.exit(0));

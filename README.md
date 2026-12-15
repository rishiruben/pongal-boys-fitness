# Show Up (Pongal Boys Fitness)

A self-hosted fitness and nutrition challenge board with automated Strava workout syncing and a nightly AI-evaluated daily scoring pipeline.

## Features

- **Challenge Leaderboard (`/api/leaderboard`):** Tracks participant standings and daily scores.
- **Activity & Nutrition Logging (`/api/log`):** Logs daily workouts and nutrition entries.
- **Strava OAuth & Sync (`/api/strava/auth`, `/api/strava/callback`, `/api/strava/sync`):** Automatically imports workouts from Strava, with built-in **Simulator Mode** when Strava API credentials are left blank for local testing.
- **Participant Management (`/api/users`):** Manage challenge participants and profiles.
- **Nightly AI Scoring Pipeline:** CLI scripts export daily logs as an evaluation prompt and ingest structured JSON scores back into SQLite.

## Tech Stack

- **Framework:** Next.js 16 + React 19 + TypeScript
- **Database:** SQLite via Prisma 7 (`@prisma/adapter-better-sqlite3` & `better-sqlite3`)

## Quick Start (Local Development)

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file in the project root:
   ```env
   DATABASE_URL="file:./dev.db"
   NEXT_PUBLIC_BASE_URL="http://localhost:3000"

   # Optional: leave blank to run in Simulator Mode
   STRAVA_CLIENT_ID=""
   STRAVA_CLIENT_SECRET=""
   ```

3. Generate the Prisma client and initialize the SQLite database:
   ```bash
   npx prisma generate
   npx prisma migrate dev --name init
   ```

4. *(Optional)* Seed sample participants and workouts:
   ```bash
   npm run seed
   ```

5. Start the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Nightly AI Scoring Scripts

- `npm run evaluate-day` — Generates the evaluation prompt for yesterday's logs (or pass a date: `npm run evaluate-day -- 2026-08-15`).
- `npm run save-scores -- ./temp_scores.json` — Saves evaluated JSON scores into SQLite.
- `npm run test-loop` — Exercises the AI scoring loop locally.

For full Ubuntu production hosting with PM2, Cloudflare Tunnel, and cron automation, see [DEPLOYMENT.md](./DEPLOYMENT.md).

## Production on the home server (sandboxed)

The live app is public through Tailscale Funnel, so it runs boxed in, away from everything else on the host:

```
internet ─► Tailscale Funnel (:443) ─► 127.0.0.1:8050  host bridge ─► app.sock ─┐
                                                                                │  bubblewrap sandbox
                       www.strava.com:443 ◄─ allow-listed CONNECT ◄─ egress.sock ◄┤  (own network namespace:
                                                                                │   no LAN, no tailnet,
                                                    Next.js on 127.0.0.1:3000 ◄─┘   no host services)
```

- `deploy/sandbox/sandbox.sh` starts `bridge.py host` and the app inside `bwrap`. The sandbox sees an empty home directory with only Node and this repo (read-only), plus writable `data/` and `.next/cache`. It cannot see `~/.hermes`, credentials, or other processes.
- Outbound traffic is allowed only to `www.strava.com:443`, and only when it resolves to a public address.
- Verify the box at any time: `APP_NAME=check LISTEN=127.0.0.1:18050 deploy/sandbox/sandbox.sh check`. Every line except the app's own files and Strava must say BLOCKED.
- Host-specific probe targets (LAN services, tailnet, the public hostname) live in the git-ignored `deploy/sandbox/probe-targets.local.json`, so this public repo doesn't map the home network.
- Units live in `deploy/systemd/` (copy to `~/.config/systemd/user/`). `pongal-funnel-off.timer` turns Funnel off on 2027-01-15 and keeps the app reachable inside the tailnet only.
- Security headers are set in `next.config.ts`; Strava OAuth callbacks must carry the signed-in person's id as `state`.

## Contributing

`main` is what runs on the server, and only the owner merges into it.

1. Fork the repo on GitHub, then work on a branch in your fork.
2. Before you push, run `npm ci`, `npx tsc --noEmit`, `npm test` and `npx next build`. All four must pass.
3. Open a pull request against `main` and say what you changed and how you checked it.
4. Never commit `.env` files, databases (`data/`, `*.db`), sync or sign-in links, or anyone's real health data.

Each pull request gets a security review before it's approved, because the app runs on a home server. A merge doesn't deploy by itself; the server pulls `main`, runs the tests and build, and restarts.

## License

MIT — see [LICENSE](./LICENSE) for details.

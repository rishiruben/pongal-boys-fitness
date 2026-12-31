# Show Up (Pongal Boys Fitness)

A self-hosted fitness competition for a group of friends. Steps and workouts sync from people's phones, turn into points, and everyone shows up on one Board.

## What it does

- **The Board, two ways.** *Track* draws the race on a running track: one lane each, so a gap on the track is a gap in points, with a replay filmed from just behind you. *Season* shows everyone's points day by day; drag to any day to see the standings then and what each person did. Each device remembers which one it showed last.
- **Points for showing up.** Every 1,000 steps after the first 3,000 of a day earn a point, and so do 5 minutes of exercise. A day counts from 3 points and stops at 20. The Points tab explains it, with a calculator. Competitions that started in 2026 keep their older rates (`src/lib/activities.ts`).
- **Automatic sync.** iPhone through Apple Health, Android through Health Connect, and Strava. A workout that arrives twice counts once.
- **One app on Android.** The [Show Up Android app](https://github.com/rishiruben/show-up-android) shows this same site and syncs Health Connect by itself. On iPhone, Show Up stays a web page you add to the home screen.
- **Competitions and teams.** Any dates, a 4-digit code to join, and optional teams.
- **Double points.** The organiser can make one person's points count twice in a competition, under a name everyone sees.
- **Sign-in by personal link.** No passwords. Anyone holding a sign-in link is that person, so treat links like passwords.

## How it fits together

Next.js 16 and React 19 on SQLite, through Prisma 7. Points are never stored: `src/lib/scoring.ts` works them out from raw steps and workouts on every read, so a rule change applies to the whole competition at once.

| Where | What |
|---|---|
| `src/lib/board.ts` | loads one competition and scores it |
| `src/lib/race.ts` | the standings at any moment, replay timing, chart maths |
| `src/lib/track.ts`, `runner.ts`, `tags.ts` | the running track on a canvas: camera, runners, name tags |
| `src/components/Race.tsx` | the time shown and the words; `Track.tsx` and `Season.tsx` only draw it |
| `src/app/api/ingest/[token]` | where phones send their data |
| `src/app/api/app`, `src/lib/app-bridge.ts` | what the Android app asks when someone signs in, and how pages talk to it |

## Run it locally

```bash
npm ci && npx prisma generate
export DATABASE_URL=file:./data/qa.db
mkdir -p data && npx prisma migrate deploy
npx tsx scripts/seed-demo.ts   # demo people; prints a sign-in link for each
npm run dev                    # http://localhost:3000, then open one of the links
```

Strava sync needs `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET` in `.env`; everything else works without them.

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
- Units live in `deploy/systemd/` (copy to `~/.config/systemd/user/`). `pongal-funnel-off.timer` turns Funnel off on 2027-02-01 and keeps the app reachable inside the tailnet only.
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

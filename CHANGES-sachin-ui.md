# sachin-ui: what changed

Two commits on top of `main` (5a45398):

1. **UI**: a Cycles-style restyle, loading skeletons and entrance motion. Works on its own.
2. **Functional**: competitions (4-digit codes, a month or custom dates), teams inside each competition, a team-race leaderboard, a welcome screen and player pages.

Checks on the final commit: `npx tsc --noEmit`, `npm test` (33 tests), `npx next build`. The UI commit was also built and tested on its own. ESLint reports the same two findings as `main` (`forms.tsx`, `PasteLink.tsx`); nothing new.

---

## 1. UI

**Look**

- Manrope type, self-hosted through `@fontsource-variable/manrope` 5.3.0, because the sandboxed server can't reach Google Fonts. Light, large numbers.
- Soft grey page, borderless white cards with 24px corners and a soft shadow. Black for primary buttons, toggles, numbered steps and your own avatar (white in dark mode). The theme accent is now only for data: rings, bars, highlights.
- The Today card is a dark feature card. The challenge progress bar is a tick ruler, and the week chart on Me uses thin line bars with today in black.
- The bottom nav is a floating dock. The current tab is a white pill with its label; the others are icons only.
- `PAGE_BG` in `lib/appearance.ts` matches the new page colours, so the phone status bar matches.
- Fixes: inputs in two-column forms line up when a label wraps; the Points table no longer runs off its card.

**Loading and motion**

- Loading skeletons for the Board and Me: soft shimmering blocks shaped like the page. They fade in after 0.15s, so a fast load never flashes one. The Board moved into the `(board)` route group so it can have its own `loading.tsx`; the URL is still `/`.
- Entrance: sections soften into place one after another (rise, blur to sharp, about 80ms apart). The Today ring draws in, week bars grow upward day by day, and meters grow.
- Numbers (today's points, steps, streak, totals) count up when they first appear and glide to new values when the Board refreshes every 60 seconds, instead of restarting from 0.
- Everything switches off when the phone's "reduce motion" setting is on.

## 2. Functional

**Competitions** (Compete tab, new in the dock)

- Lists your active competitions with dates, day count, a progress ruler, and your team and its place (or your own place). A Finished list sits below.
- **Start one:** a calendar month (this one or the next two) or your own dates, with teams on or off. It gets a 4-digit code, shown on a "ready" screen with Copy and Share buttons and "Set up teams".
- **Join one:** enter the code, see a preview (name, organiser, dates, who's in), then join. If it has teams you go to "Pick your team", otherwise to the Board.
- The Board shows one competition at a time, the one you last opened on this device (cookie `pbf_comp`). Without a pick it shows the live one that started most recently, then the next upcoming, then the last finished. The competition name at the top of the Board links back to Compete.
- Organisers (whoever started it, or the app organiser) get a Manage page: rename, change dates, switch teams on or off, open its Teams page.
- An invite shared from the Board carries the competition's code (`/join/<invite>?c=1234`), so a new person signs up straight into that competition. Someone already in the app who opens it goes to the join preview instead.
- Settings no longer holds the challenge dates; it keeps the group name, time zone, food journal, Shortcut link and invite.

**Teams** (per competition)

- The organiser's Teams page: add teams with one of 8 colours (no two teams share a colour), rename, recolour, delete (people go to "Not on a team" and keep their points), and move people with a Move screen.
- Members not on a team see "Pick your team" on the Board. Picking shows a full-screen welcome in the team colour (teammates in a huddle, a place sticker, a Leaderboard button). After that only the organiser can move them.
- Points follow the person: a team's total is the sum of its current members' totals, so moving someone moves their points too.

**Board (leaderboard) with teams**

- A dark "Team race" card: each team's runner sprints along a tick-ruler lane to its total. The leader wears a crown and the others show how far behind they are.
- "Top players": one column per team with its players best first. Two teams fill the width; more scroll sideways with snap.
- Without teams, the Board keeps the individual leaderboard. The organiser also sees a "Split into teams" prompt.

**Player pages** (`/people/[id]`, from the team columns)

- Team, rank on the team and overall, points, streak, workouts, this week's chart, points by activity, and recent workouts with Cheer. Has its own loading skeleton.

## Data model

New tables only (migration `20261213183519_competitions`); no existing table changes.

- `Competition`: name, startDate, endDate, 4-digit code, teamsOn, createdBy.
- `Membership`: a person in a competition, plus their team in it.
- `Team`: belongs to a competition; name unique within it.

Points are still never stored. Each competition scores the same workouts and steps that fall inside its dates, so one workout counts in every competition you're in that covers that day.

## Deploying

- The systemd unit already runs `prisma migrate deploy` before start, so the migration applies on its own.
- The first time the app loads after that, the existing challenge (name and dates from Settings, organiser kept) becomes the first competition (id `first`) with everyone in it, and gets a 4-digit code. This was tested on a scratch database, including two requests arriving at once: exactly one competition is created.
- After deploying, the organiser opens Compete to see the code, and Me → Teams to make teams.

## Security

- Wrong competition codes are limited to 8 an hour per person, and you must be signed in to try. The counter lives in server memory and resets on restart.
- Joining uses the code itself, never just the competition id.
- Every team and competition change checks, inside the server action, that the caller is that competition's organiser. Members are sent away from the organiser pages, tested as a normal member.
- One person can run at most 10 unfinished competitions, so nobody can use up the code space.

## Not done yet

- Leaving or deleting a competition, and issuing a new code.
- A toast when a teammate logs a workout (seen in the Oelora reference).

## Trying it locally

```bash
npm ci
DATABASE_URL="file:./data/demo-comp.db" npx prisma migrate deploy
DATABASE_URL="file:./data/demo-comp.db" npx tsx scripts/seed-demo.ts
```

The seed prints sign-in links for six demo people. "Pongal Boys Fitness" (code 4827) has two teams, and Pradeep isn't on one, to try picking a team. "Warm-up Weeks" is finished. Set `DATABASE_URL` in `.env` to the same file and run `npm run dev`.

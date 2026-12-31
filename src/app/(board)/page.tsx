import Link from "next/link";
import { headers } from "next/headers";
import { currentUser } from "@/lib/session";
import { loadBoard } from "@/lib/board";
import { getSettings } from "@/lib/settings";
import { publicBaseUrl } from "@/lib/strava";
import { CheerButton } from "@/components/QuickToggles";
import Race, { type RaceLane } from "@/components/Race";
import ShowUpGrid from "@/components/ShowUpGrid";
import GoalMoment from "@/components/GoalMoment";
import GoalBar from "@/components/GoalBar";
import AutoRefresh from "@/components/AutoRefresh";
import PasteLink from "@/components/PasteLink";
import ShareButton from "@/components/ShareButton";
import Twice from "@/components/Twice";
import Icon, { KindIcon } from "@/components/Icon";
import Art from "@/components/Art";
import TeamColumns from "@/components/TeamColumns";
import CompetitionSheet, { PickButton } from "@/components/CompetitionSheet";
import { JoinCodeForm } from "@/components/CompeteForms";
import { canManage, memberCounts, myCompetitions, type MembershipWithCompetition } from "@/lib/competitions";
import { getKind } from "@/lib/activities";
import { getRaceView } from "@/lib/appearance";
import { dayInfo, rangeLabel } from "@/lib/competition-core";
import { dayDeed, teamDeed } from "@/lib/deeds";
import { earned, gapLine, listNames, ordinal, pts, steps, workoutLine } from "@/lib/format";
import { dailyPoints, dateRange, fillParts, rival, sumDays } from "@/lib/race";
import { stepsToGoal } from "@/lib/scoring";
import { teamClass } from "@/lib/teams";
import { personTone } from "@/lib/tones";
import { daysBetween, formatDay, relativeDay } from "@/lib/time";
import { appVersion, phoneFrom } from "@/lib/android-app";
import { openCompetition } from "../compete-actions";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const me = await currentUser();
  if (!me) return <SignedOut invalid={sp.signin === "invalid"} />;

  const { list, today, current: cur } = await myCompetitions(me);
  if (!cur) return <NoCompetition name={me.name} />;
  const [b, counts, view] = await Promise.all([
    loadBoard({ competition: cur.competition, viewerTz: me.timezone, feedLimit: Infinity }),
    memberCounts(list.map((m) => m.competition.id)),
    getRaceView(),
  ]);
  const mine = b.people.find((p) => p.id === me.id)!;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const comp = b.competition;
  const inviteUrl = `${publicBaseUrl(origin)}/join/${b.settings.joinCode}?c=${comp.code}`;
  const notSynced = mine.sources.filter((s) => s !== "manual").length === 0;
  const ua = h.get("user-agent");
  const wantsApp = phoneFrom(ua) === "android" && !appVersion(ua);
  const hasTeams = comp.teamsOn && b.teams.length > 0;
  const isAdmin = await canManage(comp, me.id);
  const upcoming = b.phase === "upcoming";
  const finished = b.phase === "finished";
  const startsIn = daysBetween(b.today, comp.startDate);
  const winners = hasTeams
    ? b.teams.filter((t) => t.rank === 1 && t.total > 0).map((t) => t.name)
    : b.people
        .filter((p) => p.rankTotal === 1 && p.total > 0)
        .sort((x, y) => Number(y.id === me.id) - Number(x.id === me.id))
        .map((p) => (p.id === me.id ? "You" : p.name));
  const headline = upcoming ? `Starts ${startsIn === 1 ? "tomorrow" : `in ${startsIn} days`}` : !finished ? undefined : winners.length ? `${listNames(winners)} won` : "Finished";
  const near = rival(b.people, me.id);
  const place = b.phase === "live" && mine.total > 0 && near ? `You're ${ordinal(mine.rankTotal)} overall, ${gapLine(mine.total, near.total, near.short)}.` : "";
  const goal = b.goal;
  const now = b.days.get(me.id)?.get(b.today);
  const toGo = mine.today >= goal ? 0 : stepsToGoal(mine.todaySteps, (now?.activityPoints ?? 0) - (now?.footPoints ?? 0), mine.double !== null, b.rules);

  // The race and the grid read the same daily totals the scores are summed from.
  const dates = dateRange(comp.startDate, comp.endDate);
  const raced = dates.slice(0, b.dayNumber);
  const daily = new Map(b.people.map((p) => [p.id, dailyPoints(b.days.get(p.id), raced, comp.endDate)]));
  const workouts = Map.groupBy(b.feed, (f) => `${f.userId} ${f.localDate}`);
  const deeds = (id: string) => raced.map((d) => dayDeed(workouts.get(`${id} ${d}`) ?? [], b.days.get(id)?.get(d)?.steps ?? 0));
  const lanes: RaceLane[] = hasTeams
    ? b.teams.map((t) => ({
        id: t.id,
        name: t.name,
        short: t.name,
        tone: teamClass(t.color),
        me: t.id === mine.teamId,
        daily: sumDays(t.members.map((m) => daily.get(m.id)!), raced.length),
        deeds: raced.map((_, i) => teamDeed(t.members.map((m) => ({ name: m.id === me.id ? "You" : m.short, points: daily.get(m.id)![i] })))),
        waiting: false,
      }))
    : [...b.people]
        .sort((x, y) => x.rankTotal - y.rankTotal || x.name.localeCompare(y.name))
        .map((p) => ({
          id: p.id,
          name: p.id === me.id ? "You" : p.name,
          short: p.id === me.id ? "You" : p.short,
          tone: personTone(p.index, p.id === me.id),
          me: p.id === me.id,
          href: p.id === me.id ? "/me" : `/people/${p.id}`,
          daily: daily.get(p.id)!,
          deeds: deeds(p.id),
          waiting: !p.synced,
          double: p.double,
        }));
  // A workout worth four ordinary days bends the season chart, so it gets a note there.
  const best = b.feed.reduce<(typeof b.feed)[number] | undefined>((top, f) => (f.points > (top?.points ?? 20) ? f : top), undefined);
  const hero = b.people.find((p) => p.id === best?.userId);
  const big = best &&
    hero && {
      lane: hasTeams ? (hero.teamId ?? "") : hero.id,
      day: raced.indexOf(best.localDate),
      // The whole day in that sport, so it agrees with the list under the chart.
      text: `${hero.id === me.id ? "You" : hero.short}: ${dayDeed(workouts.get(`${hero.id} ${best.localDate}`)!.filter((f) => f.kindKey === best.kindKey), 0).text}`,
    };

  const gridDates = raced.slice(-42);
  const teamTones = new Map(b.teams.map((t) => [t.id, teamClass(t.color)]));
  const tones = new Map(b.people.map((p) => [p.id, (hasTeams && p.teamId && teamTones.get(p.teamId)) || personTone(p.index, p.id === me.id)]));
  const grid = b.people
    .map((p) => ({
      id: p.id,
      name: p.short,
      href: p.id === me.id ? "/me" : `/people/${p.id}`,
      me: p.id === me.id,
      tone: tones.get(p.id)!,
      points: gridDates.map((d) => b.days.get(p.id)?.get(d)?.total ?? 0),
      counted: dates.filter((d) => (b.days.get(p.id)?.get(d)?.total ?? 0) >= goal).length,
      total: p.total,
      synced: p.synced,
    }))
    .sort((x, y) => y.counted - x.counted || y.total - x.total || x.name.localeCompare(y.name));

  const double = new Map(b.people.map((p) => [p.id, p.double]));
  const showed = dates.map((d) => (b.days.get(me.id)?.get(d)?.total ?? 0) >= goal);
  const showedCount = showed.filter(Boolean).length;
  const loose = b.people.filter((p) => !p.teamId);
  const feed = b.feed.slice(0, 15);
  const feedDays = [...new Set(feed.map((f) => f.localDate))].sort().reverse();

  return (
    <div className="reveal">
      <AutoRefresh seconds={60} />
      <header className="top">
        <div className="top-row">
          <CompetitionSheet name={comp.name} currentId={comp.id}>
            <CompetitionList list={list} today={today} currentId={comp.id} counts={counts} />
            <JoinOrStart />
          </CompetitionSheet>
          {isAdmin ? (
            <Link href={`/compete/${comp.id}/edit`} className="icon-btn" aria-label={`Manage ${comp.name}`}>
              <Icon name="settings" size={20} />
            </Link>
          ) : null}
        </div>
      </header>

      {notSynced ? (
        <Link href="/sync" className="card nudge">
          <span>
            <strong>{wantsApp ? "Get the Show Up app" : "Connect your phone"}</strong>
            <span className="sub">{wantsApp ? "It replaces this page and sends your steps and workouts by itself." : "Steps and workouts then count without typing anything."}</span>
          </span>
          <span className="btn primary small">Set up</span>
        </Link>
      ) : null}

      {hasTeams && !mine.teamId && !finished ? (
        <Link href="/team" className="card nudge">
          <span>
            <strong>Pick your team</strong>
            <span className="sub">Your points count for the team you join.</span>
          </span>
          <span className="btn primary small">Pick</span>
        </Link>
      ) : null}

      <Race
        // A new race when someone joins it, so everyone gets a lane.
        key={`${comp.id} ${lanes.filter((l) => !l.waiting).map((l) => l.id).sort()}`}
        // With the start date, so a competition that starts again doesn't run on from its old points.
        id={`${comp.id} ${comp.startDate}`}
        title={hasTeams ? "Team race" : "The race"}
        lanes={lanes}
        dates={dates}
        raced={raced.length}
        live={b.phase === "live"}
        headline={headline}
        status={upcoming ? `Points count from ${formatDay(comp.startDate)}` : undefined}
        view={view}
        goal={{ done: mine.today >= goal, day: b.today, left: !hasTeams && toGo > 0 ? `${steps(toGo)} more ${toGo === 1 ? "step" : "steps"} to reach ${goal} points` : undefined }}
        big={big}
        today={
          finished ? (
            <section className="today">
              <p className="today-head">
                <b>{mine.total > 0 ? `You showed up on ${showedCount} of ${dates.length} days` : "You didn't score this time"}</b>
                {mine.total > 0 ? <span>{pts(mine.total)} points</span> : null}
              </p>
              <GoalBar parts={showed.map(Number)} label={`${showedCount} of ${dates.length} days with ${goal} or more points`} />
            </section>
          ) : (
            <section className="today">
              <div className="today-head">
                <b>{upcoming ? "Today is practice" : toGo > 0 ? `${steps(toGo)} ${toGo === 1 ? "step" : "steps"} to go today` : "You showed up today"}</b>
                <GoalMoment done={mine.today >= goal} day={b.today}>
                  <span>{mine.today < goal ? `${pts(mine.today)} of ${goal} points` : `${pts(mine.today)} points`}</span>
                </GoalMoment>
              </div>
              <GoalBar parts={fillParts(mine.today, goal)} label={`${pts(mine.today)} of ${goal} points today`} />
              <p className="today-foot">
                <span>{`${upcoming ? "Points don't count yet. " : ""}${steps(mine.todaySteps)} steps so far`}</span>
                {mine.streak > 0 ? (
                  <span className="streak">
                    <Icon name="flame" size={16} />
                    {mine.streak}-day streak
                  </span>
                ) : null}
              </p>
              {hasTeams && place ? <p className="today-foot">{place}</p> : null}
            </section>
          )
        }
      />

      {hasTeams ? <TeamColumns teams={b.teams} meId={me.id} started={!upcoming} /> : null}
      {hasTeams && loose.length ? <p className="fine cols-note">{`Not on a team yet: ${listNames(loose.map((p) => `${p.id === me.id ? "you" : p.short}${upcoming ? "" : ` (${pts(p.total)})`}`))}.`}</p> : null}

      {upcoming ? null : <ShowUpGrid rows={grid} dates={gridDates} live={b.phase === "live"} goal={goal} />}

      <section className="card">
        <h2>Latest workouts</h2>
        {feed.length === 0 ? (
          <div className="empty-state">
            <Icon name="activity" size={28} />
            <p className="empty">{upcoming ? `Workouts from ${formatDay(comp.startDate)} on show up here.` : finished ? "Nobody logged a workout." : "No workouts yet. Synced and hand-added workouts show up here."}</p>
          </div>
        ) : (
          feedDays.map((date) => (
            <div key={date} className="feed-group">
              <h3 className="feed-day">{relativeDay(date, b.today)}</h3>
              <ul className="feed">
                {feed
                  .filter((f) => f.localDate === date)
                  .map((f) => {
                    const cheered = f.cheers.some((c) => c.fromUserId === me.id);
                    const own = f.userId === me.id;
                    const label = f.title && f.title !== f.kindLabel ? f.title : f.kindLabel;
                    return (
                      <li key={f.id} className={tones.get(f.userId)}>
                        <KindIcon kind={f.kindKey} />
                        <div className="feed-body">
                          <p className="feed-title">
                            <strong>{own ? "You" : f.userName}</strong>
                            <Twice name={double.get(f.userId)} />
                          </p>
                          <p>{workoutLine(label, getKind(f.kindKey), f.distanceM, f.durationSec)}</p>
                          {own && f.cheers.length ? <p className="cheers">Cheered by {listNames(f.cheers.map((c) => c.name))}</p> : null}
                        </div>
                        <div className="feed-side">
                          <span className={f.inSteps ? "pts soft" : "pts"}>{earned(f)}</span>
                          {own ? null : <CheerButton activityId={f.id} cheered={cheered} count={f.cheers.length} name={f.userName} />}
                        </div>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))
        )}
      </section>

      {comp.teamsOn && !hasTeams && isAdmin && !finished ? (
        <Link href="/teams" className="card nudge">
          <span>
            <strong>Split into teams</strong>
            <span className="sub">Name teams, pick colours, and the Board becomes a team race.</span>
          </span>
          <span className="btn primary small">Set up</span>
        </Link>
      ) : null}

      {finished ? (
        <section className="card row-card">
          <div>
            <h2>Start the next one</h2>
            <p className="sub">Pick the dates, then send everyone the new code.</p>
          </div>
          <Link href="/compete/new" className="btn primary small">
            Start
          </Link>
        </section>
      ) : (
        <section className="card row-card">
          <div>
            <h2>Invite friends</h2>
            <p className="sub">The link adds them to {comp.name}. If they already have the app, the code is {comp.code}.</p>
          </div>
          <ShareButton url={inviteUrl} text={`Join ${comp.name} on Show Up. The code is ${comp.code}.`} label="Share link" />
        </section>
      )}
    </div>
  );
}

/** Every competition you're in, live ones first. Tapping one shows it on this page. */
function CompetitionList({ list, today, currentId, counts }: { list: MembershipWithCompetition[]; today: string; currentId: string; counts: Map<string, number> }) {
  const order = { live: 0, upcoming: 1, finished: 2 } as const;
  const rows = list
    .map((m) => ({ c: m.competition, info: dayInfo(m.competition, today) }))
    .sort((x, y) => order[x.info.phase] - order[y.info.phase] || (x.info.phase === "finished" ? y.c.endDate.localeCompare(x.c.endDate) : y.c.startDate.localeCompare(x.c.startDate)));
  return (
    <ul className="comp-list">
      {rows.map(({ c, info }) => {
        const on = c.id === currentId;
        const n = counts.get(c.id) ?? 0;
        const status = info.phase === "live" ? `Day ${info.dayNumber} of ${info.totalDays}` : info.phase === "upcoming" ? `Starts ${formatDay(c.startDate)}` : "Finished";
        const body = (
          <>
            <span className="comp-pick-text">
              <span className="comp-name">{c.name}</span>
              <span className="sub">
                {status} · {rangeLabel(c)} · {n} {n === 1 ? "person" : "people"}
              </span>
              {info.phase === "live" ? (
                <span className="progress" aria-hidden>
                  <span style={{ width: `${(info.dayNumber / info.totalDays) * 100}%` }} />
                </span>
              ) : null}
            </span>
            <span className={on ? "pick-mark on" : "pick-mark"} aria-hidden>
              {on ? <Icon name="check" size={16} /> : null}
            </span>
          </>
        );
        return (
          <li key={c.id} className={info.phase === "finished" ? "done" : undefined}>
            {on ? (
              <form method="dialog">
                <button className="comp-pick on" aria-current="true" aria-label={`${c.name}, showing now`}>
                  {body}
                </button>
              </form>
            ) : (
              <form action={openCompetition.bind(null, c.id)}>
                <PickButton label={`Show ${c.name}`}>{body}</PickButton>
              </form>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Join with a 4-digit code, or start a new competition. */
function JoinOrStart() {
  return (
    <div className="join-start">
      <h3>Join with a code</h3>
      <JoinCodeForm />
      <Link href="/compete/new" className="btn big">
        <Icon name="plus" size={18} />
        Start a competition
      </Link>
    </div>
  );
}

/** Signed in but in no competition yet (new to the app, or every competition was deleted or left). */
function NoCompetition({ name }: { name: string }) {
  return (
    <div className="reveal">
      <header className="top">
        <h1>Hi {name}</h1>
        <p className="sub">You&apos;re not in a competition yet.</p>
      </header>
      <Art name="hero" />
      <section className="card">
        <p className="sub">Got a 4-digit code from a friend? Join their competition. Or start your own for a month or any dates.</p>
        <JoinOrStart />
      </section>
    </div>
  );
}

async function SignedOut({ invalid }: { invalid: boolean }) {
  const s = await getSettings();
  return (
    <section className="welcome">
      <Art name="hero" />
      <h1>{s.name}</h1>
      {s.tagline ? <p className="lead">{s.tagline}</p> : null}
      {invalid ? <p className="form-error">That sign-in link didn&apos;t work. Ask the organiser to send yours again.</p> : null}
      <div className="card">
        <p>To join, open the invite link from the group chat.</p>
        <p>Already joined? Paste your sign-in link. You&apos;ll find it on the Me tab on any device where you&apos;re signed in.</p>
        <PasteLink />
      </div>
    </section>
  );
}

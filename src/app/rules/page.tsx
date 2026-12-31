import { ACTIVITY_KINDS, DAY_LIMIT, GOAL, minutesPerPoint, rulesFor, STEP_BAR, STEPS_DAILY_CAP, STEPS_PER_POINT, STEPS_PER_POINT_ABOVE } from "@/lib/activities";
import { currentUser } from "@/lib/session";
import { currentMembership } from "@/lib/competitions";
import prisma from "@/lib/db";
import { doubledIn } from "@/lib/double-points";
import { formatDay, localDate } from "@/lib/time";
import { listNames, rateText, steps } from "@/lib/format";
import Icon, { KindIcon } from "@/components/Icon";
import PointsCalculator from "@/components/PointsCalculator";

export default async function RulesPage() {
  const me = await currentUser();
  const cur = me ? await currentMembership(me) : null;
  const doubled = cur ? await doubledIn(cur.competition.id) : new Map<string, string>();
  const others = await prisma.user.findMany({ where: { id: { in: [...doubled.keys()].filter((id) => id !== me?.id) } }, select: { name: true }, orderBy: { name: "asc" } });
  const mine = Boolean(me && doubled.has(me.id));
  const twice = [...(mine ? ["you"] : []), ...others.map((o) => o.name)];
  const rules = rulesFor(cur?.competition.startDate ?? localDate(new Date(), "UTC"));
  const simple = rules === "simple";
  const times = mine ? 2 : 1;
  const common = ACTIVITY_KINDS.filter((k) => k.common);
  const rest = ACTIVITY_KINDS.filter((k) => !k.common).sort((a, b) => a.label.localeCompare(b.label));
  return (
    <>
      <header className="page-head">
        <h1>How points work</h1>
      </header>
      <PointsCalculator key={rules} double={mine} rules={rules} />
      <section className="card prose">
        <ul className="facts">
          {simple ? <SimpleRules /> : <GoJoeRules />}
          {twice.length ? (
            <li>
              <Icon name="plus" />
              <span>
                <strong>Double points:</strong>{" "}
                {simple
                  ? `every step and minute counts twice for ${listNames(twice)}, so the first ${steps(STEP_BAR / 2)} steps earn nothing instead of ${steps(STEP_BAR)}.`
                  : `everything ${listNames(twice)} ${twice.length === 1 && !mine ? "earns" : "earn"} counts twice in this competition.`}
              </span>
            </li>
          ) : null}
          <li>
            <Icon name="refresh" />
            <span>
              <strong>Duplicates:</strong> a run that reaches both Strava and Apple Health counts once.
            </span>
          </li>
          <li>
            <Icon name="flame" />
            <span>
              <strong>Streak:</strong> a day with {GOAL[rules]} or more points keeps your streak going.
              {simple ? ` That's ${steps((STEP_BAR + GOAL.simple * STEPS_PER_POINT_ABOVE) / times)} steps or ${Math.ceil((GOAL.simple * minutesPerPoint("other")) / times)} minutes of exercise${mine ? " for you" : ""}.` : null}
            </span>
          </li>
          <li>
            <Icon name="calendar" />
            <span>
              <strong>Weekly view:</strong> starts again every Monday. Your overall points carry on.
            </span>
          </li>
          <li>
            <Icon name="trophy" />
            <span>
              <strong>Dates:</strong>{" "}
              {cur ? `${cur.competition.name} runs from ${formatDay(cur.competition.startDate)} to ${formatDay(cur.competition.endDate)}. Only those days count.` : "each competition counts the days between its start and end."}
            </span>
          </li>
        </ul>
      </section>
      {simple ? null : (
        <section className="card">
          <h2>Points table</h2>
          <table className="rates">
            <thead>
              <tr>
                <th>Activity</th>
                <th>Points</th>
                <th>
                  Max per
                  <br />
                  workout
                </th>
              </tr>
            </thead>
            <tbody>
              {common.map((k) => (
                <tr key={k.key}>
                  <td>
                    <span className="kind-cell">
                      <KindIcon kind={k.key} small />
                      {k.label}
                    </span>
                  </td>
                  <td>{rateText(k)}</td>
                  <td>{k.cap}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <details className="more">
            <summary>{rest.length} more activities</summary>
            <table className="rates">
              <tbody>
                {rest.map((k) => (
                  <tr key={k.key}>
                    <td>
                    <span className="kind-cell">
                      <KindIcon kind={k.key} small />
                      {k.label}
                    </span>
                  </td>
                    <td>{rateText(k)}</td>
                    <td>{k.cap}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
          <p className="fine">Rates follow GoJoe&apos;s points table. A run without GPS distance, such as a treadmill run, scores by time.</p>
        </section>
      )}
    </>
  );
}

/** Competitions from 2027 on. */
function SimpleRules() {
  return (
    <>
      <li>
        <Icon name="shoe" />
        <span>
          <strong>Steps:</strong> the first {steps(STEP_BAR)} steps of a day earn nothing. After that, every {steps(STEPS_PER_POINT_ABOVE)} steps earn 1 point.
        </span>
      </li>
      <li>
        <Icon name="run" />
        <span>
          <strong>Exercise:</strong> every {minutesPerPoint("other")} minutes earn 1 point, whatever the sport.
        </span>
      </li>
      <li>
        <Icon name="walk" />
        <span>
          <strong>Walks and hikes:</strong> they count once, through the day&apos;s steps or as 1 point per {minutesPerPoint("walk")} minutes, whichever earns more.
        </span>
      </li>
      <li>
        <Icon name="target" />
        <span>
          <strong>Daily limit:</strong> a day stops at {DAY_LIMIT} points.
        </span>
      </li>
    </>
  );
}

/** Competitions that started in 2026. */
function GoJoeRules() {
  return (
    <>
      <li>
        <Icon name="shoe" />
        <span>
          <strong>Steps:</strong> 1 point per {steps(STEPS_PER_POINT)} steps, up to {STEPS_DAILY_CAP} points a day (about {steps(STEPS_PER_POINT * STEPS_DAILY_CAP)} steps). A run earns points for its steps as well as its distance.
        </span>
      </li>
      <li>
        <Icon name="run" />
        <span>
          <strong>Workouts:</strong> distance sports score by distance, everything else by time. Each workout has a cap, so one long session can&apos;t win the week.
        </span>
      </li>
    </>
  );
}

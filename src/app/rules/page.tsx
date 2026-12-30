import { ACTIVITY_KINDS, STEPS_DAILY_CAP, STEPS_PER_POINT } from "@/lib/activities";
import { ACTIVE_DAY_POINTS } from "@/lib/scoring";
import { currentUser } from "@/lib/session";
import { currentMembership } from "@/lib/competitions";
import prisma from "@/lib/db";
import { doubledIn } from "@/lib/double-points";
import { formatDay } from "@/lib/time";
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
  const common = ACTIVITY_KINDS.filter((k) => k.common);
  const rest = ACTIVITY_KINDS.filter((k) => !k.common).sort((a, b) => a.label.localeCompare(b.label));
  return (
    <>
      <header className="page-head">
        <h1>How points work</h1>
      </header>
      <PointsCalculator double={mine} />
      <section className="card prose">
        <ul className="facts">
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
          {twice.length ? (
            <li>
              <Icon name="plus" />
              <span>
                <strong>Double points:</strong> everything {listNames(twice)} {twice.length === 1 && !mine ? "earns" : "earn"} counts twice in this competition.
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
              <strong>Streak:</strong> a day with {ACTIVE_DAY_POINTS} or more points keeps your streak going.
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
    </>
  );
}

import { ACTIVITY_KINDS, STEPS_DAILY_CAP, STEPS_PER_POINT } from "@/lib/activities";
import { ACTIVE_DAY_POINTS } from "@/lib/scoring";
import { currentUser } from "@/lib/session";
import { currentMembership } from "@/lib/competitions";
import { formatDay } from "@/lib/time";
import { steps } from "@/lib/format";
import Icon, { KindIcon } from "@/components/Icon";

function rate(k: (typeof ACTIVITY_KINDS)[number]) {
  if (k.mode === "distance") return k.perPoint === 1 ? "1 per km" : `1 per ${k.perPoint} km`;
  return `1 per ${k.perPoint} min`;
}

export default async function RulesPage() {
  const me = await currentUser();
  const cur = me ? await currentMembership(me) : null;
  const common = ACTIVITY_KINDS.filter((k) => k.common);
  const rest = ACTIVITY_KINDS.filter((k) => !k.common).sort((a, b) => a.label.localeCompare(b.label));
  return (
    <>
      <header className="page-head">
        <h1>How points work</h1>
      </header>
      <section className="card prose">
        <ul className="facts">
          <li>
            <Icon name="shoe" />
            <span>
            <strong>Steps:</strong> 1 point per {steps(STEPS_PER_POINT)} steps, up to {STEPS_DAILY_CAP} points a day (about {steps(STEPS_PER_POINT * STEPS_DAILY_CAP)} steps).
            </span>
          </li>
          <li>
            <Icon name="stopwatch" />
            <span>
            <strong>Workouts:</strong> distance sports score by distance, everything else by minutes. Each workout has a cap, so one long session can&apos;t win the week.
            </span>
          </li>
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
            <Icon name="trophy" />
            <span>
              <strong>This week:</strong> resets every Monday.{" "}
              {cur ? `${cur.competition.name} runs ${formatDay(cur.competition.startDate)} to ${formatDay(cur.competition.endDate)}.` : "Each competition counts the days between its start and end."}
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
              <th>Max per workout</th>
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
                <td>{rate(k)}</td>
                <td>{k.cap}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <details className="more">
          <summary>All {rest.length} other activities</summary>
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
                  <td>{rate(k)}</td>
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

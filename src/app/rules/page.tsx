import { ACTIVITY_KINDS, STEPS_DAILY_CAP, STEPS_PER_POINT } from "@/lib/activities";
import { ACTIVE_DAY_POINTS } from "@/lib/scoring";
import { getSettings } from "@/lib/settings";
import { formatDay } from "@/lib/time";
import { steps } from "@/lib/format";

function rate(k: (typeof ACTIVITY_KINDS)[number]) {
  if (k.mode === "distance") return k.perPoint === 1 ? "1 per km" : `1 per ${k.perPoint} km`;
  return `1 per ${k.perPoint} min`;
}

export default async function RulesPage() {
  const s = await getSettings();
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
            <strong>Steps:</strong> 1 point per {steps(STEPS_PER_POINT)} steps, up to {STEPS_DAILY_CAP} points a day (about {steps(STEPS_PER_POINT * STEPS_DAILY_CAP)} steps).
          </li>
          <li>
            <strong>Workouts:</strong> distance sports score by distance, everything else by minutes. Each workout has a cap, so one huge session can&apos;t win the week.
          </li>
          <li>
            <strong>Same workout twice?</strong> If your watch sends a run to both Strava and Apple Health, it counts once.
          </li>
          <li>
            <strong>Streak:</strong> a day with {ACTIVE_DAY_POINTS} or more points keeps your streak going.
          </li>
          <li>
            <strong>Weekly race:</strong> resets every Monday. The overall table runs {formatDay(s.startDate)} to {formatDay(s.endDate)}.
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
              <th>Max / workout</th>
            </tr>
          </thead>
          <tbody>
            {common.map((k) => (
              <tr key={k.key}>
                <td>
                  {k.emoji} {k.label}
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
                    {k.emoji} {k.label}
                  </td>
                  <td>{rate(k)}</td>
                  <td>{k.cap}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <p className="fine">Rates follow GoJoe&apos;s published points table. A run without GPS distance (treadmill) scores by time instead.</p>
      </section>
    </>
  );
}

import { getKind } from "@/lib/activities";
import { pts } from "@/lib/format";
import type { DayTotal, ScoredActivity } from "@/lib/scoring";
import Icon, { KindIcon } from "./Icon";

const ROWS = 5;

/** Where someone's points came from: each sport and steps, biggest first. With only one source it would just repeat the total. */
export default function ActivityBars({ tone, counted, days, from, to }: { tone: string; counted: ScoredActivity[]; days: Map<string, DayTotal> | undefined; from: string; to: string }) {
  const sums = new Map<string, number>();
  const add = (key: string, n: number) => sums.set(key, (sums.get(key) ?? 0) + n);
  for (const s of counted) if (s.points > 0) add(getKind(s.activity.type).key, s.points);
  for (const d of days?.values() ?? []) if (d.date >= from && d.date <= to && d.stepPoints > 0) add("steps", d.stepPoints);
  const all = [...sums].map(([key, value]) => ({ key, label: key === "steps" ? "Steps" : getKind(key).label, value })).sort((x, y) => y.value - x.value);
  const rows = all.length > ROWS ? [...all.slice(0, ROWS - 1), { key: "rest", label: "Everything else", value: all.slice(ROWS - 1).reduce((n, r) => n + r.value, 0) }] : all;
  if (rows.length < 2) return null;
  const sum = rows.reduce((n, r) => n + r.value, 0);
  return (
    <section className={`card ${tone}`}>
      <h2>Points by activity</h2>
      <ul className="act-rows">
        {rows.map((r) => (
          <li key={r.key} className="act-row">
            {r.key === "steps" ? (
              <span className="kind-tile sm" aria-hidden>
                <Icon name="shoe" size={16} />
              </span>
            ) : (
              <KindIcon kind={r.key} small />
            )}
            <span>{r.label}</span>
            <span className="act-bar" aria-hidden>
              <span style={{ width: `${(r.value / sum) * 100}%` }} />
            </span>
            <b>{pts(r.value)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

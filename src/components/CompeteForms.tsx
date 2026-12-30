"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/app/actions";
import { createCompetition, lookupCode, startDouble, updateCompetition } from "@/app/compete-actions";
import type { MonthOption } from "@/lib/competition-core";
import { addDays, daysBetween } from "@/lib/time";

function Submit({ children, className = "btn primary" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? "One moment…" : children}
    </button>
  );
}

/** The final, red button that deletes a competition. */
export function DeleteButton({ children, confirm }: { children: React.ReactNode; confirm: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className="btn danger big"
      disabled={pending}
      onClick={(e) => {
        if (!window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? "Deleting…" : children}
    </button>
  );
}

function Status({ state }: { state: FormState }) {
  if (state.error) return <p className="form-error" role="alert">{state.error}</p>;
  return null;
}

/** "Join with a code" in the Board's competition sheet. */
export function JoinCodeForm() {
  const [state, action] = useActionState(lookupCode, {});
  return (
    <form action={action} className="stack">
      <div className="code-row">
        <label className="code-field">
          <span className="sr-only">Competition code</span>
          <input name="code" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="4-digit code" autoComplete="off" required />
        </label>
        <Submit>Join</Submit>
      </div>
      <Status state={state} />
    </form>
  );
}

function TeamsSwitch({ defaultOn }: { defaultOn: boolean }) {
  return (
    <label className="card switch-row">
      <span>
        <strong>Play in teams</strong>
        <span className="sub">You name the teams and pick their colours next.</span>
      </span>
      <input type="checkbox" name="teamsOn" className="switch" defaultChecked={defaultOn} role="switch" />
    </label>
  );
}

/** Start a competition: a calendar month, or your own dates. */
export function NewCompetitionForm({ months, today }: { months: MonthOption[]; today: string }) {
  const [state, action] = useActionState(createCompetition, {});
  const [span, setSpan] = useState<"month" | "custom">("month");
  const [month, setMonth] = useState(months.find((m) => !m.started)?.key ?? months[0].key);
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(addDays(today, 29));
  const picked = months.find((m) => m.key === month) ?? months[0];
  const from = span === "month" ? picked.startDate : start;
  const to = span === "month" ? picked.endDate : end;
  const length = to >= from ? daysBetween(from, to) + 1 : 0;
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

  return (
    <form action={action} className="stack">
      <label className="field">
        <span>Name</span>
        <input name="name" required minLength={2} maxLength={40} placeholder="January Reset" autoComplete="off" />
      </label>

      <div className="field">
        <span>How long</span>
        <div className="seg seg-wide" role="group" aria-label="How long">
          <button type="button" className={span === "month" ? "on" : undefined} aria-pressed={span === "month"} onClick={() => setSpan("month")}>
            A month
          </button>
          <button type="button" className={span === "custom" ? "on" : undefined} aria-pressed={span === "custom"} onClick={() => setSpan("custom")}>
            Your own dates
          </button>
        </div>
      </div>

      {span === "month" ? (
        <div className="month-chips" role="group" aria-label="Month">
          {months.map((m) => (
            <button key={m.key} type="button" className={m.key === month ? "month-chip on" : "month-chip"} aria-pressed={m.key === month} onClick={() => setMonth(m.key)}>
              <strong>{m.label}</strong>
              <span>{m.started ? `${m.year} · started` : m.year}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="two">
          <label className="field">
            <span>Starts</span>
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
          </label>
          <label className="field">
            <span>Ends</span>
            <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} required />
          </label>
        </div>
      )}
      <input type="hidden" name="startDate" value={from} />
      <input type="hidden" name="endDate" value={to} />
      <p className="fine">{length ? `${fmt(from)} to ${fmt(to)} · ${length} ${length === 1 ? "day" : "days"}` : "The end can't be before the start."}</p>

      <TeamsSwitch defaultOn />
      <Status state={state} />
      <Submit className="btn primary big">Create competition</Submit>
      <p className="fine center">You&apos;ll get a 4-digit code to share with friends.</p>
    </form>
  );
}

/** Organiser picks someone whose points count twice. */
export function DoublePointsForm({ id, people }: { id: string; people: { id: string; name: string }[] }) {
  const [state, action] = useActionState(startDouble.bind(null, id), {});
  return (
    <form action={action} className="stack">
      <div className="two">
        <label className="field">
          <span>Who</span>
          <select name="userId" defaultValue="" required>
            <option value="" disabled>
              Pick someone
            </option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Name for it</span>
          <input name="name" maxLength={30} placeholder="Double points" autoComplete="off" />
        </label>
      </div>
      <p className="fine">Everyone in the competition sees this name.</p>
      <Status state={state} />
      <Submit className="btn">Turn on</Submit>
    </form>
  );
}

/** Organiser edits name, dates and teams. */
export function EditCompetitionForm({ id, name, startDate, endDate, teamsOn }: { id: string; name: string; startDate: string; endDate: string; teamsOn: boolean }) {
  const [state, action] = useActionState(updateCompetition.bind(null, id), {});
  return (
    <form action={action} className="stack">
      <label className="field">
        <span>Name</span>
        <input name="name" defaultValue={name} required minLength={2} maxLength={40} autoComplete="off" />
      </label>
      <div className="two">
        <label className="field">
          <span>Starts</span>
          <input type="date" name="startDate" defaultValue={startDate} required />
        </label>
        <label className="field">
          <span>Ends</span>
          <input type="date" name="endDate" defaultValue={endDate} required />
        </label>
      </div>
      <TeamsSwitch defaultOn={teamsOn} />
      <Status state={state} />
      <Submit className="btn primary big">Save</Submit>
    </form>
  );
}

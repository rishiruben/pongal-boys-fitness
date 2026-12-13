"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/app/actions";
import { createTeam, pickTeam, updateTeam } from "@/app/team-actions";
import { TEAM_COLORS } from "@/lib/teams";

function Submit({ children, className = "btn primary" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? "Saving…" : children}
    </button>
  );
}

function Status({ state }: { state: FormState }) {
  if (state.error) return <p className="form-error" role="alert">{state.error}</p>;
  if (state.message) return <p className="form-ok" role="status">{state.message}</p>;
  return null;
}

function ColourPick({ value, taken }: { value: string; taken: string[] }) {
  return (
    <fieldset className="color-pick">
      <legend>Colour</legend>
      {TEAM_COLORS.map((c) => {
        const used = taken.includes(c.key);
        return (
          <label key={c.key}>
            <input type="radio" name="color" value={c.key} defaultChecked={c.key === value} disabled={used} required />
            <span className="sw-dot" style={{ background: c.swatch }} aria-hidden />
            <span>{used ? "In use" : c.label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

/** Create a team (organiser). Resets after each add so the next team can be typed straight away. */
export function NewTeamForm({ competitionId, taken, suggested }: { competitionId: string; taken: string[]; suggested: string }) {
  const [state, action] = useActionState(createTeam.bind(null, competitionId), {});
  return (
    <form action={action} className="stack" key={state.message ?? "new"}>
      <label className="field">
        <span>Team name</span>
        <input name="name" required minLength={2} maxLength={30} placeholder="Kolam Kings" autoComplete="off" />
      </label>
      <ColourPick value={suggested} taken={taken} />
      <Status state={state} />
      <Submit>Add team</Submit>
    </form>
  );
}

/** Rename or recolour a team (organiser). */
export function EditTeamForm({ teamId, name, color, taken }: { teamId: string; name: string; color: string; taken: string[] }) {
  const [state, action] = useActionState(updateTeam.bind(null, teamId), {});
  return (
    <form action={action} className="stack">
      <label className="field">
        <span>Name</span>
        <input name="name" defaultValue={name} required minLength={2} maxLength={30} autoComplete="off" />
      </label>
      <ColourPick value={color} taken={taken} />
      <Status state={state} />
      <Submit className="btn primary big">Save</Submit>
    </form>
  );
}

export interface PickOption {
  id: string;
  name: string;
  colorClass: string;
  detail: string;
  people: { id: string; name: string }[];
  avatars: React.ReactNode;
}

/** A member picks their team. */
export function PickTeamForm({ competitionId, options }: { competitionId: string; options: PickOption[] }) {
  const [state, action] = useActionState(pickTeam.bind(null, competitionId), {});
  return (
    <form action={action}>
      <div className="team-opt-list">
        {options.map((o) => (
          <label key={o.id} className={`team-opt ${o.colorClass}`}>
            <input type="radio" name="teamId" value={o.id} required />
            <span className="team-opt-head">
              <span className="team-dot" style={{ width: 14, height: 14 }} />
              <span className="team-opt-name">
                <strong>{o.name}</strong>
                <span className="fine">{o.detail}</span>
              </span>
              <span className="radio-mark" aria-hidden />
            </span>
            {o.people.length ? (
              <span className="team-opt-people">
                {o.avatars}
                <span className="fine">{o.people.map((p) => p.name).join(", ")}</span>
              </span>
            ) : null}
          </label>
        ))}
      </div>
      <Status state={state} />
      <Submit className="btn primary big">Join team</Submit>
    </form>
  );
}

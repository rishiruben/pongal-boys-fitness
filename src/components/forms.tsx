"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { addMeal, addWorkout, joinChallenge, saveStravaApp, setSteps, updateChallenge, updateProfile, type FormState } from "@/app/actions";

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

const EMOJIS = ["💪", "🏃", "🚴", "🏋️", "🧘", "🏏", "⚽", "🏸", "🔥", "🦁", "🐯", "🐘", "🦚", "🌾", "🍯", "🥥", "🌶️", "🚀"];

function useBrowserTimeZone() {
  const [tz, setTz] = useState("");
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || ""), []);
  return tz;
}

export function EmojiPicker({ name = "emoji", initial = "💪" }: { name?: string; initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <fieldset className="emoji-pick">
      <legend>Pick your icon</legend>
      <input type="hidden" name={name} value={value} />
      <div className="emoji-grid">
        {EMOJIS.map((e) => (
          <button type="button" key={e} className={e === value ? "on" : ""} onClick={() => setValue(e)} aria-label={`Icon ${e}`} aria-pressed={e === value}>
            {e}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function JoinForm({ code }: { code: string }) {
  const [state, action] = useActionState(joinChallenge, {});
  const tz = useBrowserTimeZone();
  return (
    <form action={action} className="stack">
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="timezone" value={tz} />
      <label className="field">
        <span>Your name</span>
        <input name="name" autoComplete="given-name" required minLength={2} maxLength={30} placeholder="e.g. Arjun" />
      </label>
      <EmojiPicker />
      <Status state={state} />
      <Submit className="btn primary big">Join the challenge</Submit>
    </form>
  );
}

export interface KindOption {
  key: string;
  label: string;
  emoji: string;
  mode: string;
}

export function AddWorkoutForm({ kinds, today }: { kinds: KindOption[]; today: string }) {
  const [state, action] = useActionState(addWorkout, {});
  const [type, setType] = useState(kinds[0]?.key ?? "run");
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);
  const kind = kinds.find((k) => k.key === type);
  return (
    <form action={action} className="stack" ref={formRef}>
      <label className="field">
        <span>Activity</span>
        <select name="type" value={type} onChange={(e) => setType(e.target.value)}>
          {kinds.map((k) => (
            <option key={k.key} value={k.key}>
              {k.emoji} {k.label}
            </option>
          ))}
        </select>
      </label>
      <div className="two">
        <label className="field">
          <span>Minutes</span>
          <input name="minutes" type="number" inputMode="numeric" min={2} max={600} required placeholder="30" />
        </label>
        {kind?.mode === "distance" ? (
          <label className="field">
            <span>Distance (km)</span>
            <input name="km" type="number" inputMode="decimal" step="0.01" min={0} max={300} placeholder="optional" />
          </label>
        ) : null}
      </div>
      <label className="field">
        <span>Day</span>
        <input name="date" type="date" max={today} defaultValue={today} />
      </label>
      <Status state={state} />
      <Submit>Add workout</Submit>
    </form>
  );
}

export function StepsForm({ today }: { today: string }) {
  const [state, action] = useActionState(setSteps, {});
  return (
    <form action={action} className="stack">
      <div className="two">
        <label className="field">
          <span>Steps</span>
          <input name="steps" inputMode="numeric" required placeholder="8,000" />
        </label>
        <label className="field">
          <span>Day</span>
          <input name="date" type="date" max={today} defaultValue={today} />
        </label>
      </div>
      <Status state={state} />
      <Submit>Save steps</Submit>
    </form>
  );
}

export function MealForm() {
  const [state, action] = useActionState(addMeal, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);
  return (
    <form action={action} className="inline-form" ref={formRef}>
      <input name="text" aria-label="What did you eat?" placeholder="Idli, sambar, coffee" maxLength={200} required />
      <Submit className="btn">Log</Submit>
      <Status state={state} />
    </form>
  );
}

export function ProfileForm({ name, emoji, timezone }: { name: string; emoji: string; timezone: string }) {
  const [state, action] = useActionState(updateProfile, {});
  return (
    <form action={action} className="stack">
      <label className="field">
        <span>Name</span>
        <input name="name" defaultValue={name} required minLength={2} maxLength={30} />
      </label>
      <EmojiPicker initial={emoji} />
      <label className="field">
        <span>Time zone</span>
        <input name="timezone" defaultValue={timezone} list="tz-list" />
        <datalist id="tz-list">
          {["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Asia/Kolkata", "Europe/London", "Asia/Singapore", "Asia/Dubai", "Australia/Sydney"].map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
      </label>
      <Status state={state} />
      <Submit>Save profile</Submit>
    </form>
  );
}

export function ChallengeForm(props: { name: string; tagline: string; startDate: string; endDate: string; timezone: string; foodEnabled: boolean; iosShortcutUrl: string }) {
  const [state, action] = useActionState(updateChallenge, {});
  return (
    <form action={action} className="stack">
      <label className="field">
        <span>Challenge name</span>
        <input name="name" defaultValue={props.name} maxLength={50} />
      </label>
      <label className="field">
        <span>Tagline</span>
        <input name="tagline" defaultValue={props.tagline} maxLength={80} />
      </label>
      <div className="two">
        <label className="field">
          <span>Starts</span>
          <input name="startDate" type="date" defaultValue={props.startDate} required />
        </label>
        <label className="field">
          <span>Ends</span>
          <input name="endDate" type="date" defaultValue={props.endDate} required />
        </label>
      </div>
      <label className="field">
        <span>Group time zone</span>
        <input name="timezone" defaultValue={props.timezone} />
      </label>
      <label className="field">
        <span>iPhone Shortcut link (iCloud)</span>
        <input name="iosShortcutUrl" type="url" defaultValue={props.iosShortcutUrl} placeholder="https://www.icloud.com/shortcuts/…" />
      </label>
      <label className="check">
        <input type="checkbox" name="foodEnabled" defaultChecked={props.foodEnabled} /> Food journal (no points, just for fun)
      </label>
      <label className="check">
        <input type="checkbox" name="newInvite" /> Make a new invite link (the old one stops working)
      </label>
      <Status state={state} />
      <Submit>Save settings</Submit>
    </form>
  );
}

export function StravaAppForm({ configured }: { configured: boolean }) {
  const [state, action] = useActionState(saveStravaApp, {});
  return (
    <form action={action} className="stack">
      <div className="two">
        <label className="field">
          <span>Client ID</span>
          <input name="clientId" inputMode="numeric" autoComplete="off" required placeholder={configured ? "saved" : "123456"} />
        </label>
        <label className="field">
          <span>Client Secret</span>
          <input name="clientSecret" type="password" autoComplete="off" required placeholder={configured ? "saved" : "40 characters"} />
        </label>
      </div>
      <Status state={state} />
      <Submit>{configured ? "Replace Strava keys" : "Save Strava keys"}</Submit>
    </form>
  );
}

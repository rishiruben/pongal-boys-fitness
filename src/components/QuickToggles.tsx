"use client";

import { useOptimistic } from "react";
import { setMode, toggleCheer } from "@/app/actions";

/** Cheer button that flips the moment it's tapped; the server catches up behind it. */
export function CheerButton({ activityId, cheered }: { activityId: string; cheered: boolean }) {
  const [on, setOn] = useOptimistic(cheered);
  return (
    <form
      action={async () => {
        setOn(!on);
        await toggleCheer(activityId);
      }}
    >
      <button className={`cheer${on ? " on" : ""}`} aria-pressed={on}>
        {on ? "Cheered" : "Cheer"}
      </button>
    </form>
  );
}

/** Light / Dark / Auto switch that recolours the page at once, then saves the choice for this device. */
export function ModePicker({ mode, modes }: { mode: string; modes: { key: string; label: string }[] }) {
  const [current, setCurrent] = useOptimistic(mode);
  return (
    <div className="seg" role="group" aria-label="Appearance">
      {modes.map((m) => (
        <form
          key={m.key}
          action={async () => {
            setCurrent(m.key);
            const root = document.documentElement;
            if (m.key === "auto") delete root.dataset.mode;
            else root.dataset.mode = m.key;
            await setMode(m.key);
          }}
        >
          <button className={current === m.key ? "on" : undefined} aria-pressed={current === m.key}>
            {m.label}
          </button>
        </form>
      ))}
    </div>
  );
}

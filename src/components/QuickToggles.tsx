"use client";

import { useOptimistic, useRef } from "react";
import { setMode, toggleCheer } from "@/app/actions";
import { burst, pop } from "@/lib/burst";
import Icon from "./Icon";

/** Heart that fills the moment it's tapped; the server catches up behind it. */
export function CheerButton({ activityId, cheered, count, name }: { activityId: string; cheered: boolean; count: number; name: string }) {
  const [now, setNow] = useOptimistic({ on: cheered, n: count });
  const button = useRef<HTMLButtonElement>(null);
  return (
    <form
      action={async () => {
        const on = !now.on;
        setNow({ on, n: now.n + (on ? 1 : -1) });
        if (on && button.current) {
          pop(button.current.firstElementChild!);
          burst(button.current, { count: 8, distance: 12, length: 6 });
        }
        await toggleCheer(activityId);
      }}
    >
      <button ref={button} className={`cheer${now.on ? " on" : ""}`} aria-pressed={now.on} aria-label={`Cheer ${name}`}>
        <Icon name="heart" size={20} />
        {now.n > 0 ? <span>{now.n}</span> : null}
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

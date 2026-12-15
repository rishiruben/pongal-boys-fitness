"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import Icon from "./Icon";

/**
 * The competition's name at the top of the Board. Tapping it opens a sheet over the page
 * to switch competitions, join one with a code, or start one. Nothing navigates away.
 */
export default function CompetitionSheet({ name, currentId, children }: { name: string; currentId: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Switching re-renders the Board with the new competition; the sheet closes once it has.
  useEffect(() => {
    ref.current?.close();
  }, [currentId]);
  return (
    <>
      <h1 className="switcher-title">
        <button type="button" className="switcher" aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
          <span>{name}</span>
          <Icon name="chevron-down" size={22} />
        </button>
      </h1>
      <dialog
        ref={ref}
        className="sheet"
        aria-label="Your competitions"
        onClick={(e) => {
          // A tap on the dimmed backdrop lands on the dialog itself.
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className="sheet-body">
          <div className="sheet-head">
            <h2>Your competitions</h2>
            <form method="dialog">
              <button className="icon-btn" aria-label="Close">
                <Icon name="x" size={20} />
              </button>
            </form>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}

/** A competition in the sheet; dims while the Board loads it. */
export function PickButton({ children, label }: { children: React.ReactNode; label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={pending ? "comp-pick busy" : "comp-pick"} disabled={pending} aria-busy={pending} aria-label={label}>
      {children}
    </button>
  );
}

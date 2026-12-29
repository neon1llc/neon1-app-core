// packages/portal/src/roll-button.tsx - A round icon button that says its name before it acts: the first press rolls the
// name out to the left of the icon, which stays where it is, and the second press does it.

import { useEffect, useRef, useState, type ReactNode } from "react";

// How long the opened button waits before closing, and how soon a second press counts (a double tap opens it only)
const WAIT_MS = 4000;
const SETTLE_MS = 400;

/** Closes again after a few seconds, on Escape, when focus leaves, or on a press anywhere else. `again` finishes
 * "Press again to", and `act` gets the button, so what it opens can hand focus back; `ready`
 * runs on the first press, to load what the second will need */
export function RollButton({ name, icon, again, act, ready, className = "", dialog, disabled }: { name: string; icon: ReactNode; again: string; act: (button: HTMLButtonElement) => void; ready?: () => void; className?: string; dialog?: boolean; disabled?: boolean }): React.JSX.Element {
  const [armedAt, setArmedAt] = useState<number | null>(null);
  const armed = armedAt !== null;
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!armed) return;
    const close = () => setArmedAt(null);
    const timer = window.setTimeout(close, WAIT_MS);
    // Safari doesn't focus a tapped button, so a tap elsewhere is watched for as well as the focus leaving
    const outside = (e: PointerEvent) => { if (!button.current?.contains(e.target as Node)) close(); };
    document.addEventListener("pointerdown", outside, true);
    return () => { clearTimeout(timer); document.removeEventListener("pointerdown", outside, true); };
  }, [armed]);
  return (
    <>
      <button ref={button} className={`roll-btn ${className}${armed ? " armed" : ""}`} type="button" disabled={disabled} aria-label={name} title={armed ? undefined : name} aria-haspopup={dialog ? "dialog" : undefined}
        onClick={(e) => {
          // Safari leaves a tapped button unfocused, so it takes focus here for Escape and leaving it to close it
          if (armedAt === null) { e.currentTarget.focus({ preventScroll: true }); setArmedAt(e.timeStamp); ready?.(); return; }
          if (e.timeStamp - armedAt >= SETTLE_MS) { setArmedAt(null); act(e.currentTarget); }
        }}
        // Escape closes the button and leaves the menu open
        onKeyDown={(e) => { if (armed && e.key === "Escape") { e.stopPropagation(); setArmedAt(null); } }}
        // Safari drops a button's focus as it's pressed, which would close it under the finger before the press counted
        onMouseDown={(e) => e.preventDefault()}
        onBlur={() => setArmedAt(null)}>
        <span className="roll-name" aria-hidden="true">{name}</span>
        <span className="roll-icon" aria-hidden="true">{icon}</span>
      </button>
      <span className="sr-only" role="status">{armed ? `Press again to ${again}.` : ""}</span>
    </>
  );
}

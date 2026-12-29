// packages/portal/src/load-line.tsx - The loading line: the top bar's colored bottom edge empties and grows from left to
// right while a section's pieces arrive. It follows what has arrived, creeps a little between pieces, fills once the
// section is ready, and never makes anything wait for it. A section ready within 150 ms leaves it alone.
// Prior art: NProgress (trickle, one fill at the end) and Turbo's progress bar (shown only after a delay).

import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";

export interface LoadLineState {
  /** rest: the bar's own line. loading: growing. filling: ready, showing full before it rests */
  phase: "rest" | "loading" | "filling";
  /** 0 to 1 */
  value: number;
}

const SHOW_AFTER_MS = 150;
const CREEP_EVERY_MS = 200;
const FULL_FOR_MS = 250;
// What pieces and creeping can reach; only `done` fills the rest
const CEILING = 0.9;
const START = 0.08;

const REST: LoadLineState = { phase: "rest", value: 1 };

export function createLoadLine(reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) {
  let state = REST;
  let total = 0, arrived = 0, failed = false, busy = false, turn = 0;
  let show: ReturnType<typeof setTimeout> | undefined, creep: ReturnType<typeof setInterval> | undefined, rest: ReturnType<typeof setTimeout> | undefined;
  const heard = new Set<() => void>();
  const set = (next: LoadLineState) => { state = next; heard.forEach((f) => f()); };
  const stop = () => { clearTimeout(show); clearInterval(creep); clearTimeout(rest); show = creep = rest = undefined; };
  const real = () => (total ? START + (CEILING - START) * (arrived / total) : START);
  const grow = () => {
    set({ phase: "loading", value: real() });
    if (!reduced()) creep = setInterval(() => set({ phase: "loading", value: state.value + (CEILING - state.value) * 0.05 }), CREEP_EVERY_MS);
  };
  const line = {
    /** A new section was asked for. Mid-load, the line starts over from the left at once */
    begin() {
      const showing = state.phase === "loading";
      stop();
      turn++;
      total = arrived = 0;
      failed = false;
      busy = true;
      if (showing) grow();
      else {
        if (state.phase !== "rest") set(REST);
        show = setTimeout(grow, SHOW_AFTER_MS);
      }
    },
    /** One piece of the section: a read, or its code. Pieces of a section already left don't count */
    track<T>(piece: Promise<T>): Promise<T> {
      if (!busy) return piece;
      const mine = turn;
      total++;
      const settle = (ok: boolean) => {
        if (mine !== turn || !busy) return;
        arrived++;
        failed ||= !ok;
        // Never backwards: a piece asked for late only slows what is left
        if (state.phase === "loading") set({ phase: "loading", value: Math.max(state.value, real()) });
      };
      void piece.then(() => settle(true), () => settle(false));
      return piece;
    },
    /** The section is on screen. After a failed piece the line goes back to rest without filling: the page says what failed */
    done() {
      if (!busy) return;
      busy = false;
      stop();
      if (state.phase !== "loading" || failed) return set(REST);
      set({ phase: "filling", value: 1 });
      rest = setTimeout(() => set(REST), FULL_FOR_MS);
    },
    subscribe(f: () => void) { heard.add(f); return () => { heard.delete(f); }; },
    state: () => state,
    /** Which load this is: the drawn line is a new element for each, so it starts empty instead of shrinking back */
    turn: () => turn,
  };
  return line;
}

export type LoadLineStore = ReturnType<typeof createLoadLine>;

/** Draws the line. Put it last inside the top bar, which must be positioned (sticky is) */
export function LoadLine({ line, label = "Loading" }: { line: LoadLineStore; label?: string }) {
  const { phase, value } = useSyncExternalStore(line.subscribe, line.state, line.state);
  const loading = phase === "loading";
  // Said aloud only for a wait long enough to wonder about
  const [say, setSay] = useState(false);
  useEffect(() => {
    if (!loading) return setSay(false);
    const t = setTimeout(() => setSay(true), 1_000);
    return () => clearTimeout(t);
  }, [loading]);
  return (
    <>
      <span key={phase === "rest" ? "rest" : line.turn()} className="load-line" data-phase={phase} style={{ "--load": value } as CSSProperties}
        {...(loading ? { role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(value * 100) } : { "aria-hidden": true })} />
      <span className="load-line-say" role="status">{say ? label : ""}</span>
    </>
  );
}

// packages/portal/src/menukeys.ts - Arrow keys inside the open menu: Up and Down step between its links and buttons,
// Home and End jump to the first and last. Tab still works as before. The organization chooser and the
// switches keep their own arrow keys.


import type { KeyboardEvent } from "react";


const OWN = "[role=listbox], [role=menu], [role=radiogroup], [role=tablist], .org-full, [data-portal-own]";

/** Put on the menu's `onKeyDown`; does nothing unless the menu is open */
export function menuArrows(e: KeyboardEvent<HTMLElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const menu = e.currentTarget;
  const from = e.target instanceof Element ? e.target : null;
  if (!menu.classList.contains("open") || !from || from.closest(OWN)) return;
  const stops = [...menu.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)")]
    .filter((el) => !el.closest(OWN) && el.getAttribute("role") !== "switch" && el.getClientRects().length > 0);
  const at = stops.indexOf(from as HTMLElement);
  if (at < 0) return;
  const to = e.key === "Home" ? 0 : e.key === "End" ? stops.length - 1 : Math.min(stops.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)));
  e.preventDefault();
  stops[to]?.focus();
}

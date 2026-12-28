// packages/ui/src/settings.js - <n1-settings>, the one settings dialog for every neon1 product (framework-free, so the plain-JS
// site and the React portals share it). Rows: theme (swatch grid, each showing its light and dark side), mode, size, motion,
// cookies, and "use here only" (the per-product override, see prefs.js). A portal adds rows of its own by putting elements with
// data-n1-settings-row inside the tag.
//
// Use:  <n1-settings product="site" noun="preferences" lowercase cookies></n1-settings>
//       <button class="n1-settings-btn" data-n1-settings-open aria-label="settings">…gear…</button>      (gearSvg())
// Any element with data-n1-settings-open opens it. The cookie row's button fires "n1:settings-cookies" on the document;
// the product listens and opens its own consent choices.
//
// The panel's pieces are shared: a product's other dialogs take them with installPanelStyles() and these classes, so they look
// and behave as Settings does. panelHead() is the title line with its X. In .n1-settings-body each group after the first sits
// under a rule; a <legend> is its label. .n1-rows holds rows one 44px pitch apart (.n1-use is a switch row), .n1-field a
// labelled input, .n1-input the input, .n1-line an input with its button, and .n1-links a row of links with .sep between them.
// An item that needs explaining takes infoButton() at its label and infoNote() right after it, wired by wireInfo(): one
// small box that floats over the panel, opened by hover, keyboard focus, click, or tap. A control of a product's own
// opens one the same way with data-n1-note, its note named by aria-controls.
// Prior art: Inclusive Components' toggletips (a real button, pressed rather than hovered) for the (i); the native <dialog> modal pattern (focus held inside, Escape, inert page) as in Radix Dialog; GitHub's appearance
// panel (a swatch per theme); Linear's single preferences surface. The title carries an edge-to-edge rule, targets are 44px
// and inputs 16px so a phone never zooms.

import { PAIRS, THEMES, SCALES, SCALE_MIN, SCALE_MAX, SCALE_STEP, CONTENTS, CONTENT_MIN, CONTENT_MAX, CONTENT_STEP } from "./pairs.js";
import { createPrefs, watch } from "./prefs.js";

import { gearSvg } from "./gear.js";
export { gearSvg };

const CSS = `
html.n1-settings-open { overflow: hidden; }   /* the page keeps its scrollbar's room by padding (open() below gives back what the lock freed, and only that): a gutter reserved here would shift a short page that had no scrollbar */
.n1-settings { box-sizing: border-box; width: round(down, min(30rem, calc(100vw - var(--sp-4, 1rem) * 2)), 2px); max-height: round(down, min(92dvh, 44rem), 2px); margin: auto; padding: 0; border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-radius: var(--r-lg, 12px); background: var(--panel, #fff); color: var(--text, #111); overflow: hidden; --lh-xs: 1rem; --lh-ui: 1.25rem; --lh-md: 1.25rem; font: var(--fs-ui, .875rem) / var(--lh-ui) var(--sans, system-ui, sans-serif); box-shadow: var(--lift-deep, 0 12px 32px rgb(0 0 0 / .3)); opacity: 0; translate: 0 var(--sp-2, .5rem); scale: .98; transition: opacity var(--t-base, .3s) var(--ease-open, ease), translate var(--t-base, .3s) var(--ease-open, ease), scale var(--t-base, .3s) var(--ease-open, ease); }
.n1-settings[open] { display: flex; flex-direction: column; }
.n1-settings.n1-shown { opacity: 1; translate: 0 0; scale: 1; }
.n1-settings.n1-shown:not([open]) { opacity: 0; }
.n1-settings::backdrop { background: rgb(0 0 0 / .55); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); /* a blur shows the page stepping back on a dark page, where a black wash cannot */ opacity: 0; transition: opacity var(--t-base, .3s) var(--ease, ease); }
.n1-settings.n1-shown::backdrop { opacity: 1; }
.n1-settings * { box-sizing: border-box; }
.n1-settings:focus { outline: none; }
.n1-settings { overscroll-behavior: contain; will-change: opacity, translate, scale; }
.n1-settings-head { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3, .75rem); padding: var(--sp-2, .5rem) var(--sp-2, .5rem) var(--sp-2, .5rem) var(--pad-card, 1rem); border-bottom: 1px solid var(--line, rgb(0 0 0 / .14)); }
.n1-settings-head h2 { margin: 0; padding-top: var(--sp-0, .125rem); font-size: var(--fs-md, .9375rem); line-height: var(--lh-md); font-weight: 650; color: var(--text, inherit); }
.n1-settings-x { display: inline-grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: var(--r-pill, 999px); background: transparent; color: var(--text, inherit); cursor: pointer; }
.n1-settings-x:hover { background: var(--accent-soft, rgb(0 0 0 / .06)); color: var(--accent, inherit); }
.n1-settings-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; -webkit-overflow-scrolling: touch; padding: var(--pad-card, 1rem); display: grid; align-content: start; gap: var(--sp-5, 1.5rem); }
.n1-settings-body > :not(:first-child) { border-top: 1px solid var(--line, rgb(0 0 0 / .14)); padding-top: var(--sp-5, 1.5rem); }
.n1-settings-body > [hidden] { display: none; }
/* A short screen cuts a panel off: a shade at the cut shows there is more, and goes once the end is reached (Lea Verou's scrolling shadows) */
.n1-settings-body { background: linear-gradient(transparent, var(--panel, #fff) 70%) bottom / 100% 3rem no-repeat local, radial-gradient(farthest-side at 50% 100%, light-dark(rgb(0 0 0 / .22), rgb(255 255 255 / .16)), transparent) bottom / 100% .75rem no-repeat scroll; }
.n1-settings fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
.n1-settings legend { float: left; width: 100%; padding: 0; margin: 0 0 var(--sp-4, 1rem); font-size: var(--fs-xs, .75rem); line-height: var(--lh-xs); font-weight: 600; color: var(--muted, inherit); letter-spacing: .02em; }
.n1-settings legend ~ * { clear: both; }
/* Rows and the slider bring their own room above, so their label adds none; what the last row adds below is taken back */
.n1-settings legend:has(+ .n1-rows, ~ .n1-range) { margin-bottom: 0; }
.n1-rows { margin: 0 0 calc(-1 * var(--sp-3, .75rem)); padding: 0; list-style: none; }
.n1-rows > * { display: flex; align-items: center; min-height: 44px; }
.n1-settings .n1-rows > .n1-use { padding: 0; border: 0; }
.n1-field { display: grid; gap: var(--sp-1, .25rem); font-size: var(--fs-xs, .75rem); color: var(--muted, inherit); }
.n1-input { width: 100%; min-width: 0; min-height: 44px; margin: 0; padding: 0 var(--sp-3, .75rem); border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-radius: var(--r-md, 8px); background: transparent; color: var(--text, inherit); font: inherit; font-size: max(1rem, 16px); }   /* 16px keeps a phone from zooming in */
.n1-input[aria-invalid="true"] { border-color: var(--err, #c4251c); }
.n1-line { display: flex; align-items: flex-end; gap: var(--sp-2, .5rem); }
.n1-line > :first-child { flex: 1 1 auto; }
.n1-line > .n1-btn { flex: none; }
/* A row of links: lowercase, a backslash between, the footer's face and spacing */
.n1-links { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 8px; margin: 0; font: var(--fs-xs, .75rem) var(--mono, ui-monospace, monospace); color: var(--muted, inherit); }
.n1-links .sep { margin: 0 .2em; }
.n1-links :is(a, button) { margin: -14px 0; padding: 14px 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; text-decoration: underline 1px; text-underline-offset: 3px; text-decoration-color: color-mix(in srgb, currentColor 55%, transparent); }
.n1-links button { color: var(--accent, inherit); }
.n1-links :is(a, button):hover { color: var(--accent, inherit); text-decoration-color: currentColor; }
.n1-settings :is(.n1-input, .n1-btn, .n1-links a, .n1-links button, .n1-settings-x):focus-visible { outline: 2px solid var(--focus, var(--accent, currentColor)); outline-offset: 2px; }
.n1-input[aria-invalid="true"]:focus-visible { outline-color: var(--err, #c4251c) !important; }
@media (max-width: 599px) { .n1-links { column-gap: var(--sp-1, .25rem); } }
.n1-settings input[type=radio], .n1-settings input[type=checkbox] { position: absolute; top: 0; left: 0; opacity: 0; width: 1px; height: 1px; margin: 0; }
.n1-sw-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-2, .5rem); }
.n1-sw { position: relative; display: grid; gap: var(--sp-2, .5rem); justify-items: stretch; padding: var(--sp-2, .5rem); border: 1px solid var(--line, rgb(0 0 0 / .14)); border-radius: var(--r-md, 8px); cursor: pointer; font-size: var(--fs-sm, .8125rem); line-height: var(--lh-xs); color: var(--text, inherit); }
.n1-sw > span:last-child { text-align: center; }
.n1-sw:hover { border-color: var(--line-strong, currentColor); }
.n1-sw:has(input:checked) { border-color: var(--accent, currentColor); box-shadow: 0 0 0 1px var(--accent, currentColor); font-weight: 600; }
.n1-sw:has(input:focus-visible), .n1-seg label:has(input:focus-visible), .n1-use:has(input:focus-visible), .n1-range:has(input:focus-visible) { outline: 2px solid var(--focus, var(--accent, currentColor)); outline-offset: 2px; }
.n1-chip { display: grid; grid-template-columns: repeat(2, round(down, calc((100% - var(--sp-1, .25rem)) / 2), 1px)); gap: var(--sp-1, .25rem); width: 100%; }
/* One half of a preview: a small page painted with the theme's own role tokens (data-pv carries them), a bar with the blend underline, a card with a heading, a muted line and an accent button. A hairline in its own ink separates it from the panel behind it */
.n1-pv { position: relative; display: grid; grid-template-rows: .5rem 1fr; min-height: 3.75rem; overflow: hidden; border-radius: var(--r-xs, 4px); background: var(--paper); color: var(--ink); box-shadow: inset 0 0 0 1px var(--line-strong); font: 600 var(--fs-xs, .75rem) / 1 var(--sans, system-ui, sans-serif); }
.n1-pv-bar { position: relative; background: var(--surface); }
.n1-pv-bar::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: var(--accent-blend, var(--accent)); }
.n1-pv-card { display: grid; align-content: center; gap: var(--sp-0, .125rem); margin: var(--sp-1, .25rem); padding: var(--sp-1, .25rem); border-radius: var(--r-xs, 4px); background: var(--surface); box-shadow: 0 0 0 1px var(--line); }
.n1-pv-card b { font-size: var(--fs-xs, .75rem); line-height: 1; font-weight: 700; color: var(--ink); }
.n1-pv-card i { display: block; height: 2px; width: 70%; border-radius: var(--r-pill, 99px); background: var(--muted); font-style: normal; }
.n1-pv-card u { display: block; height: 6px; width: 46%; border-radius: var(--r-pill, 99px); background: var(--accent-blend, var(--accent)); text-decoration: none; }
/* Matrix's character: mono type; the dark side alone glows (heading and button) and hints at falling code */
.n1-pv[data-fx="matrix"] { font-family: var(--mono, ui-monospace, monospace); }
.n1-pv[data-fx="matrix"] .n1-pv-card b { color: var(--accent); }
.n1-pv[data-fx="matrix"][data-pv$=".dark"] .n1-pv-card b { text-shadow: 0 0 6px var(--glow); }
.n1-pv[data-fx="matrix"][data-pv$=".dark"] .n1-pv-card u { box-shadow: 0 0 6px var(--glow); }
.n1-pv[data-fx="matrix"][data-pv$=".dark"] { background-image: repeating-linear-gradient(90deg, transparent 0 7px, rgb(0 230 118 / .16) 7px 8px); }
.n1-seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-radius: var(--r-md, 8px); overflow: hidden; }
.n1-seg label { display: grid; place-items: center; min-height: 44px; padding: 0 var(--sp-3, .75rem); cursor: pointer; font-size: var(--fs-ui, .875rem); color: var(--text, inherit); }
.n1-seg label > span { padding-top: var(--sp-0, .125rem); }
.n1-seg label + label { border-left: 1px solid var(--line, rgb(0 0 0 / .14)); }
.n1-seg label:hover { background: var(--accent-soft, rgb(0 0 0 / .06)); }
.n1-seg label:has(input:checked) { background: var(--accent, #000); color: var(--accent-ink, #fff); font-weight: 600; }
/* Size: a native range snapping to 12.5 steps, with a tick under each step (longer at 75, 100, 125, 150) and the value beside the legend */
.n1-range { --th: 1.5rem; position: relative; display: block; }
.n1-range input { display: block; width: 100%; height: 44px; margin: 0; padding: 0; background: transparent; cursor: pointer; appearance: none; -webkit-appearance: none; }
.n1-range input::-webkit-slider-runnable-track { height: 4px; border-radius: var(--r-pill, 99px); background: var(--line-strong, rgb(0 0 0 / .4)); }
.n1-range input::-moz-range-track { height: 4px; border-radius: var(--r-pill, 99px); background: var(--line-strong, rgb(0 0 0 / .4)); }
.n1-range input::-webkit-slider-thumb { -webkit-appearance: none; width: var(--th); height: var(--th); margin-top: calc((4px - var(--th)) / 2); border: 2px solid var(--panel, #fff); border-radius: 50%; background: var(--accent, #000); box-shadow: 0 0 0 1px var(--accent, #000); }
.n1-range input::-moz-range-thumb { box-sizing: border-box; width: var(--th); height: var(--th); border: 2px solid var(--panel, #fff); border-radius: 50%; background: var(--accent, #000); box-shadow: 0 0 0 1px var(--accent, #000); }
.n1-ticks { position: absolute; left: calc(var(--th) / 2); right: calc(var(--th) / 2); top: 34px; height: .625rem; pointer-events: none; }
.n1-ticks i { position: absolute; top: 0; left: round(nearest, var(--p, 0%), 1px); width: 1px; height: 4px; background: var(--line-strong, rgb(0 0 0 / .4)); }
.n1-ticks i.long { height: .625rem; background: var(--muted, #666); }
.n1-scale-val { float: right; font-weight: 600; color: var(--text, inherit); font-variant-numeric: tabular-nums; }
.n1-row { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3, .75rem); min-height: 44px; }
.n1-row > span { font-size: var(--fs-ui, .875rem); }
.n1-btn { min-height: 44px; padding: 0 var(--sp-4, 1rem); border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-radius: var(--r-md, 8px); background: transparent; color: var(--accent, inherit); font: 600 var(--fs-sm, .8125rem) / var(--lh-xs) var(--sans, system-ui, sans-serif); cursor: pointer; }
.n1-btn:hover { background: var(--accent-soft, rgb(0 0 0 / .06)); border-color: var(--accent, currentColor); }
.n1-use:has(:disabled) { opacity: .5; cursor: default; }
.n1-i { flex: none; display: grid; place-items: center start; width: 44px; height: 44px; margin: 0; padding: 0 0 0 var(--sp-2, .5rem); border: 0; border-radius: var(--r-md, 8px); background: none; color: var(--accent, currentColor); font: inherit; cursor: pointer; }
/* A capital's height, centered on the small letters of the label beside it */
.n1-i svg { width: 12px; height: 12px; border-radius: 50%; translate: 0 .07em; }
.n1-i[aria-expanded="true"] svg, .n1-i:hover svg { background: var(--accent-soft, rgb(0 0 0 / .06)); }
.n1-i:focus-visible { outline: 2px solid var(--focus, var(--accent, currentColor)); outline-offset: -2px; }
.n1-settings .n1-about { position: fixed; inset: auto; z-index: 2; box-sizing: border-box; width: min(17rem, calc(100vw - 1rem)); height: fit-content; margin: 0; padding: var(--sp-2, .5rem) var(--sp-3, .75rem); border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-left: 2px solid var(--accent, currentColor); border-radius: var(--r-md, 8px); background: var(--panel, #fff); box-shadow: var(--lift-deep, 0 8px 24px rgb(0 0 0 / .3)); color: var(--text, inherit); font: 400 var(--fs-sm, .8125rem) / var(--lh-md) var(--sans, system-ui, sans-serif); letter-spacing: normal; text-align: left; }
.n1-settings .n1-about[hidden] { display: none; }
/* A note's last line, such as how long something is kept, in the theme's color */
.n1-settings .n1-about .n1-life { display: block; margin-top: var(--sp-1, .25rem); color: var(--accent, inherit); }
.n1-settings legend .n1-i { position: relative; z-index: 1; display: inline-grid; margin: -14px 0; vertical-align: middle; }
.n1-settings .n1-here { justify-content: flex-start; gap: 0; cursor: default; }
.n1-here > span { font-size: inherit; }
.n1-here > .n1-tap { margin-left: auto; display: flex; align-items: center; min-height: 44px; cursor: pointer; }
.n1-here > label:first-child { cursor: pointer; }
.n1-use { position: relative; display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3, .75rem); min-height: 45px; padding-top: var(--sp-3, .75rem); border-top: 1px solid var(--line, rgb(0 0 0 / .14)); cursor: pointer; }
.n1-use .n1-tr { position: relative; flex: none; width: 44px; height: 26px; border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-radius: var(--r-pill, 99px); background: transparent; }
.n1-use .n1-tr::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: var(--muted, #666); transition: translate var(--t-base, .15s) var(--ease, ease); }
.n1-use input:checked + .n1-tr { border-color: var(--accent, #000); background: var(--accent-soft, rgb(0 0 0 / .08)); }
.n1-use input:checked + .n1-tr::after { translate: 18px 0; background: var(--accent, #000); }
@media (prefers-reduced-motion: reduce) { .n1-settings, .n1-settings::backdrop, .n1-use .n1-tr::after { transition: none; } }
:root[data-motion="off"] .n1-settings, :root[data-motion="off"] .n1-settings::backdrop { transition: none; }
@media (max-width: 480px) { .n1-settings { width: round(down, calc(100vw - var(--sp-3, .75rem) * 2), 2px); max-height: round(down, 94dvh, 2px); } .n1-sw-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`;

const T = {
  settings: "settings", only: "use these settings only on", close: "close", theme: "theme", mode: "mode", light: "light", dark: "dark", system: "system",
  aboutControls: "size of buttons, menus, and fields", aboutContent: "size of page text and pictures",
  aboutOnly: "keeps changes made here from following you to neon1's other apps",
  controls: "controls", content: "content", motion: "motion", full: "full", reduced: "reduced", cookies: "cookies", manage: "manage",
};
let sheet = null;
/* The title line of a panel: the title, and the X that closes it */
export const panelHead = (id, title, close) => `<div class="n1-settings-head"><h2 id="${id}">${title}</h2><button type="button" class="n1-settings-x" aria-label="${close}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
const INFO = '<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5.4" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M6 5.4v3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="6" cy="3.5" r=".8" fill="currentColor"/></svg>';
/* The (i) beside a label, and the note it opens; `id` is the note's */
export const infoButton = (id, label) => `<button type="button" class="n1-i" aria-expanded="false" aria-controls="${id}" aria-label="${label}">${INFO}</button>`;
export const infoNote = (id, text) => `<p class="n1-about" id="${id}" hidden>${text}</p>`;
/* One box open at a time, floating so nothing in the panel moves. A mouse or the keyboard's focus opens it, a click or
   tap opens the same one and holds it, the pointer may rest on it, and Escape or a press elsewhere shuts it. Escape shuts
   it before it shuts the dialog. Returns closeAll() */
export const wireInfo = (root) => {
  // A product may write its own buttons before this module has loaded; they get the glyph and their description here
  for (const b of root.querySelectorAll(".n1-i")) { if (!b.firstChild) b.innerHTML = INFO; b.setAttribute("aria-describedby", b.getAttribute("aria-controls")); }
  let open = null, held = false, timer = 0;
  const OPENER = ".n1-i, [data-n1-note]";
  // Only the (i) is a disclosure: a switch with a note of its own has no expanded state to say
  const expanded = (b, on) => { if (b.matches(".n1-i")) b.setAttribute("aria-expanded", String(on)); };
  const noteOf = (b) => root.querySelector(`[id="${b.getAttribute("aria-controls")}"]`);
  const floats = typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype;
  const within = (el) => !!open && !!el && (open.contains(el) || noteOf(open).contains(el));
  const hide = () => {
    clearTimeout(timer);
    if (!open) return;
    const note = noteOf(open);
    expanded(open, false);
    if (floats && note.matches(":popover-open")) note.hidePopover();
    note.hidden = true;
    open = null; held = false;
  };
  // Under its (i)'s whole tap area, so it clears the row's own switch, or over it where the screen or the panel ends
  // first; and always inside the panel's padding
  const place = (b, note) => {
    const at = b.getBoundingClientRect(), panel = (b.closest("dialog") || root).getBoundingClientRect(), view = window.visualViewport;
    const top = view?.offsetTop || 0, height = view?.height || innerHeight;
    const pad = parseFloat(getComputedStyle(root.querySelector(".n1-settings-body") || root).paddingLeft) || 16;
    note.style.maxWidth = `${panel.width - pad * 2}px`;
    // A switch's own note sits beside it, so it never covers the switch under it
    if (!b.matches(".n1-i") && at.left - 8 - note.offsetWidth >= panel.left + pad) {
      note.style.left = `${at.left - 8 - note.offsetWidth}px`;
      note.style.top = `${at.top + (at.height - note.offsetHeight) / 2}px`;
      return;
    }
    note.style.left = `${Math.max(panel.left + pad, Math.min(at.left, panel.right - pad - note.offsetWidth))}px`;
    const under = at.bottom + 2;
    note.style.top = `${under + note.offsetHeight > Math.min(top + height, panel.bottom) - 8 ? Math.max(top + 8, at.top - note.offsetHeight - 2) : under}px`;
  };
  const show = (b) => {
    clearTimeout(timer);
    if (open === b) return;
    hide();
    const note = noteOf(b);
    note.hidden = false;
    // The top layer keeps it clear of the dialog's own clipping and transform
    if (floats) { note.popover = "manual"; note.showPopover(); }
    expanded(b, true);
    open = b;
    place(b, note);
  };
  root.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const b = e.target.closest?.(OPENER);
    if (b) show(b); else if (within(e.target)) clearTimeout(timer);
  });
  root.addEventListener("pointerout", (e) => {
    if (e.pointerType !== "mouse" || held || !within(e.target) || within(e.relatedTarget)) return;
    clearTimeout(timer);
    timer = setTimeout(hide, 200);
  });
  root.addEventListener("click", (e) => {
    const b = e.target.closest?.(OPENER);
    if (!b) return;
    if (open === b && held) return hide();
    show(b);
    held = true;
  });
  root.addEventListener("focusin", (e) => { const b = e.target.closest?.(OPENER); if (b?.matches(":focus-visible")) show(b); });
  root.addEventListener("focusout", (e) => { if (open && e.target === open && !within(e.relatedTarget)) hide(); });
  root.addEventListener("pointerdown", (e) => { if (open && !within(e.target)) hide(); }, true);
  root.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); hide(); } });
  root.addEventListener("scroll", hide, true);
  root.addEventListener("close", hide);
  addEventListener("resize", hide);
  return hide;
};
export const installPanelStyles = () => {
  if (sheet) return;
  try { sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; }
  catch { const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); sheet = s; }
};
// The name a product goes by in the dialog: "site settings", "use these settings only on site"
const LABELS = { site: "site", "1neon": "1NEON", admin: "admin", bright: "bright" };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const sentence = (s) => `${cap(s)}.`;
let uid = 0;

export class N1Settings extends HTMLElement {
  connectedCallback() {
    if (this.dialog) return;
    installPanelStyles();
    this.lc = this.hasAttribute("lowercase");
    this.product = this.getAttribute("product") || "site";
    this.label = this.getAttribute("label") || LABELS[this.product] || this.product;
    this.prefs ||= createPrefs({ product: this.product });
    if (!this.prefs.__watched) { watch(this.prefs); this.prefs.__watched = true; }
    this.extras = [...this.querySelectorAll("[data-n1-settings-row]")];
    this.id0 = `n1s${++uid}`;
    this.dialog = document.createElement("dialog");
    // The dialog holds still while a slider moves: it takes neither size (tokens: [data-scale-exempt])
    this.dialog.setAttribute("data-scale-exempt", "");
    this.dialog.className = "n1-settings";
    this.dialog.setAttribute("aria-labelledby", `${this.id0}-t`);
    this.dialog.tabIndex = -1;
    this.append(this.dialog);
    this.closeInfo = wireInfo(this.dialog);
    this.dialog.addEventListener("close", () => this.#closed());
    this.dialog.addEventListener("click", (e) => { if (e.target === this.dialog) this.close(); });
    this.dialog.addEventListener("change", (e) => this.#changed(e));
    this.dialog.addEventListener("input", (e) => this.#input(e));
    // Escape closes with the same ease as the close button
    this.dialog.addEventListener("cancel", (e) => { e.preventDefault(); this.close(); });
    // Escape belongs to the dialog while it is open: no menu or panel behind it sees the key
    this.dialog.addEventListener("keydown", (e) => { if (e.key === "Escape") e.stopPropagation(); });
    this.dialog.addEventListener("click", (e) => { if (e.target.closest?.(".n1-settings-x")) this.close(); if (e.target.closest?.("[data-n1-cookies]")) document.dispatchEvent(new CustomEvent("n1:settings-cookies")); });
    this.unsub = this.prefs.subscribe(() => { if (this.dialog.open) this.#sync(); });
    this.#opener = (e) => { const b = e.target.closest?.("[data-n1-settings-open]"); if (b) { e.preventDefault(); this.open(b); } };
    document.addEventListener("click", this.#opener);
    this.#pop = () => { if (this.dialog.open && !history.state?.n1s) { this.#viaBack = true; this.dialog.classList.remove("n1-shown"); this.dialog.close(); } };
    addEventListener("popstate", this.#pop);
    this.hidden = false;
  }
  disconnectedCallback() { document.removeEventListener("click", this.#opener); removeEventListener("popstate", this.#pop); this.unsub?.(); }

  #opener; #pop; #closing = false; #from = null; #viaBack = false; #pushed = false;
  t(k) { return this.lc ? T[k] : cap(T[k]); }
  // A product that calls these something else says so with `noun` ("preferences"), which is then the whole title
  title() { const t = this.getAttribute("noun") || `${this.label} ${T.settings}`; return this.lc ? t : cap(t); }
  only() { const t = this.getAttribute("noun") ? T.only.replace(T.settings, this.getAttribute("noun")) : T.only; return this.lc ? t : cap(t); }

  #build() {
    const id = this.id0, t = (k) => this.t(k);
    const half = (n, mode) => `<span class="n1-pv"${PAIRS[n].effects ? ` data-fx="${PAIRS[n].effects}"` : ""} data-pv="${n}.${mode}"><span class="n1-pv-bar"></span><span class="n1-pv-card"><b>Aa</b><i></i><u></u></span></span>`;
    const sw = THEMES.map((n) => `<label class="n1-sw"><input type="radio" name="${id}-theme" value="${n}"><span class="n1-chip" aria-hidden="true">${half(n, "light")}${half(n, "dark")}</span><span>${this.lc ? PAIRS[n].label : cap(PAIRS[n].label)}</span></label>`).join("");
    const slider = (key, label, steps, min, max, step) => `<fieldset><legend>${t(label)}${infoButton(`${id}-about-${key}`, `about ${t(label)}`)}<span class="n1-scale-val" data-n1-val="${key}"></span></legend>${infoNote(`${id}-about-${key}`, sentence(T[label === "controls" ? "aboutControls" : "aboutContent"]))}<div class="n1-range"><input type="range" name="${id}-${key}" min="${min}" max="${max}" step="${step}" aria-label="${t(label)}"><div class="n1-ticks" aria-hidden="true">${steps.map((v, i) => `<i${v % 50 === 0 ? ' class="long"' : ""} data-pos="${(i / (steps.length - 1) * 100).toFixed(4)}"></i>`).join("")}</div></div></fieldset>`;
    const seg = (name, items) => `<div class="n1-seg">${items.map(([v, l]) => `<label><input type="radio" name="${id}-${name}" value="${v}"><span>${l}</span></label>`).join("")}</div>`;
    this.dialog.innerHTML = `
      ${panelHead(`${id}-t`, this.title(), t("close"))}
      <div class="n1-settings-body">
        <fieldset><legend>${t("theme")}</legend><div class="n1-sw-grid">${sw}</div></fieldset>
        <fieldset><legend>${t("mode")}</legend>${seg("mode", [["light", t("light")], ["dark", t("dark")], ["system", t("system")]])}</fieldset>
        ${slider("scale", "controls", SCALES, SCALE_MIN, SCALE_MAX, SCALE_STEP)}
        ${slider("content", "content", CONTENTS, CONTENT_MIN, CONTENT_MAX, CONTENT_STEP)}
        <fieldset><legend>${t("motion")}</legend>${seg("motion", [["full", t("full")], ["reduced", t("reduced")]])}</fieldset>
        ${this.hasAttribute("cookies") ? `<div class="n1-row"><span>${t("cookies")}</span><button type="button" class="n1-btn" data-n1-cookies>${t("manage")}</button></div>` : ""}
        <div class="n1-extras"></div>
        <div><div class="n1-use n1-here"><label for="${id}-here">${this.only()} ${this.label}</label>${infoButton(`${id}-about-here`, `about ${this.only()} ${this.label}`)}<label class="n1-tap"><input type="checkbox" id="${id}-here" name="${id}-here"><span class="n1-tr" aria-hidden="true"></span></label></div>${infoNote(`${id}-about-here`, sentence(T.aboutOnly))}</div>
      </div>`;
    // Set through CSSOM, not style attributes, so a strict style-src policy allows the tick positions
    for (const i of this.dialog.querySelectorAll(".n1-ticks i")) i.style.setProperty("--p", `${i.dataset.pos}%`);
    const host = this.dialog.querySelector(".n1-extras");
    if (this.extras.length) for (const e of this.extras) host.append(e); else host.remove();
  }
  #sync() {
    const r = this.prefs.get(), id = this.id0, q = (n, v) => this.dialog.querySelector(`input[name="${id}-${n}"][value="${v}"]`);
    for (const [n, v] of [["theme", r.theme], ["mode", r.mode], ["motion", r.motion]]) { const el = q(n, v); if (el) el.checked = true; }
    for (const key of ["scale", "content"]) {
      const range = this.dialog.querySelector(`input[name="${id}-${key}"]`);
      if (range) { range.value = String(r[key]); range.setAttribute("aria-valuetext", `${r[key]} percent`); }
      const val = this.dialog.querySelector(`[data-n1-val="${key}"]`); if (val) val.textContent = `${r[key]}%`;
    }
    this.dialog.querySelector(`input[name="${id}-here"]`).checked = this.prefs.isOverride();
  }
  #input(e) {
    const el = e.target;
    if (!(el instanceof HTMLInputElement) || el.type !== "range") return;
    const key = el.name.slice(this.id0.length + 1);
    if (key !== "scale" && key !== "content") return;
    const v = Number(el.value);
    el.setAttribute("aria-valuetext", `${v} percent`);
    const val = this.dialog.querySelector(`[data-n1-val="${key}"]`); if (val) val.textContent = `${v}%`;
    this.prefs.set({ [key]: v });
  }
  #changed(e) {
    const el = e.target, id = this.id0;
    if (!(el instanceof HTMLInputElement) || el.type === "range") return;
    if (el.name === `${id}-here`) { this.prefs.setOverride(el.checked); this.#sync(); return; }
    const key = el.name.slice(id.length + 1);
    if (!["theme", "mode", "motion"].includes(key)) return;
    this.prefs.set({ [key]: el.value });
  }

  open(from) {
    if (!this.dialog) return;
    if (!this.dialog.firstChild) this.#build();
    this.#from = from || document.activeElement;
    this.#sync();
    this.closeInfo();
    if (!this.dialog.open) {
      this.dialog.classList.remove("n1-shown");
      this.dialog.showModal();
      // Two frames: the first paints the dialog at its start, the second sets the end, so the ease runs
      requestAnimationFrame(() => requestAnimationFrame(() => this.dialog.classList.add("n1-shown")));
    }
    // The scroll lock removes a classic scrollbar: what it frees is given back as padding, so nothing moves sideways
    const root = document.documentElement, before = root.clientWidth;
    root.classList.add("n1-settings-open");
    const freed = root.clientWidth - before;
    if (freed > 0) root.style.paddingRight = `${freed}px`;
    // Back closes it on a phone: the dialog takes one history entry while it is open
    try { history.pushState({ ...(history.state || {}), n1s: 1 }, ""); this.#pushed = true; } catch { this.#pushed = false; }
    // The dialog itself takes focus, so a screen reader reads its title and no control shows a ring before a key is pressed
    this.dialog.focus({ preventScroll: true });
    this.dispatchEvent(new CustomEvent("n1:settings-open", { bubbles: true }));
  }
  // Closing runs the ease out first (nothing when motion is reduced, the durations are zero), then closes the dialog
  close() {
    const d = this.dialog;
    if (!d?.open || this.#closing) return;
    const ms = Math.max(0, ...getComputedStyle(d).transitionDuration.split(",").map((x) => (parseFloat(x) || 0) * (x.includes("ms") ? 1 : 1000)));
    d.classList.remove("n1-shown");
    if (!ms) { d.close(); return; }
    this.#closing = true;
    let done = false;
    const end = () => { if (done) return; done = true; this.#closing = false; clearTimeout(t); d.removeEventListener("transitionend", on); if (d.open) d.close(); };
    const on = (e) => { if (e.target === d && e.propertyName === "opacity") end(); };
    const t = setTimeout(end, ms + 80);
    d.addEventListener("transitionend", on);
  }
  #closed() {
    document.documentElement.classList.remove("n1-settings-open");
    document.documentElement.style.removeProperty("padding-right");
    const back = this.#pushed && !this.#viaBack && history.state?.n1s;
    this.#pushed = false; this.#viaBack = false;
    // The history step goes back after the next paint, so the page's own popstate work (scroll memory, views) never lands in the frames of the close
    if (back) requestAnimationFrame(() => setTimeout(() => history.back(), 0));
    const f = this.#from; this.#from = null;
    if (f && f.isConnected) f.focus({ preventScroll: true });
    this.dispatchEvent(new CustomEvent("n1:settings-close", { bubbles: true }));
  }
}

export function defineSettings() { if (typeof customElements !== "undefined" && !customElements.get("n1-settings")) customElements.define("n1-settings", N1Settings); }
defineSettings();

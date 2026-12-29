// packages/ui/src/settings.js - <n1-settings>, the one settings dialog for every neon1 product (framework-free, so the plain-JS
// site and the React portals share it). Rows: cookies, theme (swatch grid, each showing its light and dark side), mode, size, and
// motion, scrolling between two fixed bars: the title, and "use here only" (the per-product override, see prefs.js). A portal adds rows of its own by putting elements with
// data-n1-settings-row inside the tag.
//
// Use:  <n1-settings product="site" noun="preferences" lowercase cookies></n1-settings>
//       <button class="n1-settings-btn" data-n1-settings-open aria-label="settings">…sliders…</button>      (gearSvg())
// Any element with data-n1-settings-open opens it. The cookie row's button fires "n1:settings-cookies" on the document;
// the product listens and opens its own consent choices.
//
// The panel's pieces are shared: a product's other dialogs take them with installPanelStyles() and these classes, so they look
// and behave as Settings does. panelHead() is the title line with its X, and panelFoot() the bar at the
// other end, the same height with its rule on top. Text has three styles: a bar's, a label's (<legend> or .n1-label), and a choice's (options, buttons, values). In .n1-settings-body each group after the first sits
// under a rule; a <legend> is its label. .n1-rows holds rows one 44px pitch apart (.n1-use is a switch row), .n1-field a
// labelled input, .n1-input the input, .n1-line an input with its button, and .n1-links a row of links with .sep between them.
// An item that needs explaining takes infoButton() at its label, the two in one .ink-row so they share a baseline, and infoNote() after it, wired by wireInfo(): one
// small box that floats over the panel, opened by hover, keyboard focus, click, or tap. A control of a product's own
// opens one the same way with data-n1-note, its note named by aria-controls.
// Prior art: Inclusive Components' toggletips (a real button, pressed rather than hovered) for the (i); the native <dialog> modal pattern (focus held inside, Escape, inert page) as in Radix Dialog; GitHub's appearance
// panel (a swatch per theme); Linear's single preferences surface. The title carries an edge-to-edge rule, targets are 44px
// and inputs 16px so a phone never zooms.

import { PAIRS, THEMES, SCALES, SCALE_MIN, SCALE_MAX, SCALE_STEP, CONTENTS, CONTENT_MIN, CONTENT_MAX, CONTENT_STEP } from "./pairs.js";
import { createPrefs, watch } from "./prefs.js";
import { storageBlocked } from "./privacy-state.js";

import { gearSvg } from "./gear.js";
export { gearSvg };

const CSS = `
@supports not (-webkit-touch-callout: none) { html.n1-settings-open { overflow: hidden; } }   /* an iPhone or iPad holds the page another way (holdPage below); the page keeps its scrollbar's room by padding (open() below gives back what the lock freed, and only that): a gutter reserved here would shift a short page that had no scrollbar */
.n1-settings { box-sizing: border-box; width: round(down, min(30rem, calc(100vw - var(--sp-4, 1rem) * 2)), 2px); max-height: round(down, min(92dvh, 44rem), 2px); margin: auto; padding: 0; border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-radius: var(--r-lg, 12px); background: var(--panel, #fff); color: var(--text, #111); overflow: hidden; --lh-xs: 1rem; --lh-ui: 1.25rem; --lh-md: 1.25rem; font: var(--fs-ui, .875rem) / var(--lh-ui) var(--sans, system-ui, sans-serif); box-shadow: var(--lift-float, 0 12px 32px rgb(0 0 0 / .3)); opacity: 0; translate: 0 var(--sp-2, .5rem); scale: .98; transition: opacity var(--t-base, .3s) var(--ease-open, ease), translate var(--t-base, .3s) var(--ease-open, ease), scale var(--t-base, .3s) var(--ease-open, ease); }
.n1-settings[open] { display: flex; flex-direction: column; }
.n1-settings.n1-shown { opacity: 1; translate: 0 0; scale: 1; }
.n1-settings.n1-shown:not([open]) { opacity: 0; }
.n1-settings::backdrop { background: rgb(0 0 0 / .55); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); /* a blur shows the page stepping back on a dark page, where a black wash cannot */ opacity: 0; transition: opacity var(--t-base, .3s) var(--ease, ease); }
.n1-settings.n1-shown::backdrop { opacity: 1; }
.n1-settings * { box-sizing: border-box; }
.n1-settings:focus { outline: none; }
.n1-settings { overscroll-behavior: contain; will-change: opacity, translate, scale; }
.n1-settings-head { display: flex; justify-content: space-between; gap: var(--sp-3, .75rem); padding: var(--sp-2, .5rem) var(--sp-2, .5rem) var(--sp-2, .5rem) var(--pad-card, 1rem); border-bottom: 1px solid var(--line, rgb(0 0 0 / .14)); font-size: var(--fs-md, .9375rem); line-height: var(--lh-md); font-weight: 650; }
.n1-settings-head h2 { margin: 0; font: inherit; color: var(--text, inherit); }
/* The bar at the other end: the title line's height, type, and edge-to-edge rule, on its inner side */
.n1-settings-foot { flex: none; padding: var(--sp-2, .5rem) var(--pad-card, 1rem); border-top: 1px solid var(--line, rgb(0 0 0 / .14)); font-size: var(--fs-md, .9375rem); line-height: var(--lh-md); font-weight: 650; }
.n1-settings-foot .n1-use { min-height: 44px; padding: 0; border: 0; }
/* The words and their (i) run as one line of text, so on a narrow phone the (i) follows the last word */
.n1-settings-foot .ink-row { display: block; min-width: 0; }
.n1-settings-foot .n1-i { position: relative; display: inline-block; margin: -14px -24px -14px 0; }
.n1-settings-foot .n1-links { min-height: 44px; align-items: center; font-weight: 400; }
.n1-settings-x { border-radius: var(--r-pill, 999px); color: var(--text, inherit); cursor: pointer; }
.n1-settings-x svg { --ink-h: 20px; }
.n1-settings-x:hover { background: var(--accent-soft, rgb(0 0 0 / .06)); color: var(--accent, inherit); }
.n1-settings-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; -webkit-overflow-scrolling: touch; padding: var(--pad-card, 1rem); display: grid; align-content: start; gap: var(--sp-5, 1.5rem); }
.n1-settings-body > :not(:first-child) { border-top: 1px solid var(--line, rgb(0 0 0 / .14)); padding-top: var(--sp-5, 1.5rem); }
.n1-settings-body > [hidden] { display: none; }
.n1-settings .n1-unsaved { margin: 0; text-wrap: pretty; }
/* A short screen cuts a panel off: a shade at the cut shows there is more, and goes once the end is reached (Lea Verou's scrolling shadows) */
.n1-settings-body { background: linear-gradient(transparent, var(--panel, #fff) 70%) bottom / 100% 3rem no-repeat local, radial-gradient(farthest-side at 50% 100%, light-dark(rgb(0 0 0 / .22), rgb(255 255 255 / .16)), transparent) bottom / 100% .75rem no-repeat scroll; }
.n1-settings-body:has(+ .n1-settings-foot) { background: none; }   /* the foot's rule marks the cut, as the title's does */
.n1-settings fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
.n1-settings legend { float: left; width: 100%; padding: 0; margin: 0 0 var(--sp-4, 1rem); }
.n1-settings legend, .n1-label { font-size: var(--fs-xs, .75rem); line-height: var(--lh-xs); font-weight: 600; color: var(--muted, inherit); letter-spacing: .02em; }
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
.n1-sw { position: relative; display: grid; gap: var(--sp-2, .5rem); justify-items: stretch; padding: var(--sp-2, .5rem); border: 1px solid var(--line, rgb(0 0 0 / .14)); border-radius: var(--r-md, 8px); cursor: pointer; font-size: var(--fs-ui, .875rem); line-height: var(--lh-xs); color: var(--text, inherit); }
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
.n1-seg label + label { border-left: 1px solid var(--line, rgb(0 0 0 / .14)); }
.n1-seg label:hover { background: var(--accent-soft, rgb(0 0 0 / .06)); }
.n1-seg label:has(input:checked) { background: var(--accent, #000); color: var(--accent-ink, #fff); font-weight: 600; }
/* Its border and outline are cleared because a product draws both on its own inputs; the ring is on .n1-range. Size: a native range snapping to 12.5 steps, with a tick under each step (longer at 75, 100, 125, 150) and the value beside the legend */
.n1-range { --th: 1.5rem; position: relative; display: block; }
.n1-range input[type=range] { display: block; width: 100%; height: 44px; min-height: 0; margin: 0; padding: 0; border: 0; border-radius: 0; outline: 0; background: transparent; cursor: pointer; appearance: none; -webkit-appearance: none; }
.n1-range input::-webkit-slider-runnable-track { height: 4px; border-radius: var(--r-pill, 99px); background: var(--line-strong, rgb(0 0 0 / .4)); }
.n1-range input::-moz-range-track { height: 4px; border-radius: var(--r-pill, 99px); background: var(--line-strong, rgb(0 0 0 / .4)); }
.n1-range input::-webkit-slider-thumb { -webkit-appearance: none; width: var(--th); height: var(--th); margin-top: calc((4px - var(--th)) / 2); border: 2px solid var(--panel, #fff); border-radius: 50%; background: var(--accent, #000); box-shadow: 0 0 0 1px var(--accent, #000); }
.n1-range input::-moz-range-thumb { box-sizing: border-box; width: var(--th); height: var(--th); border: 2px solid var(--panel, #fff); border-radius: 50%; background: var(--accent, #000); box-shadow: 0 0 0 1px var(--accent, #000); }
.n1-ticks { position: absolute; left: calc(var(--th) / 2); right: calc(var(--th) / 2); top: 34px; height: .625rem; pointer-events: none; }
.n1-ticks i { position: absolute; top: 0; left: round(nearest, var(--p, 0%), 1px); width: 1px; height: 4px; background: var(--line-strong, rgb(0 0 0 / .4)); }
.n1-ticks i.long { height: .625rem; background: var(--muted, #666); }
.n1-scale-val { float: right; font-size: var(--fs-ui, .875rem); font-weight: 600; letter-spacing: normal; color: var(--text, inherit); font-variant-numeric: tabular-nums; }
.n1-row { display: flex; align-items: baseline; justify-content: space-between; gap: var(--sp-3, .75rem); min-height: 44px; }
.n1-row:has(> .n1-label) { margin-block: calc(-1 * var(--sp-2, .5rem)); }   /* the button is taller than a label, so the row gives back some of its room */
.n1-label .n1-i { margin: -14px 0; }
.n1-btn { min-height: 44px; padding: 0 var(--sp-4, 1rem); border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-radius: var(--r-md, 8px); background: transparent; color: var(--accent, inherit); font: 600 var(--fs-ui, .875rem) / var(--lh-xs) var(--sans, system-ui, sans-serif); cursor: pointer; }
.n1-btn:hover { background: var(--accent-soft, rgb(0 0 0 / .06)); border-color: var(--accent, currentColor); }
.n1-use:has(:disabled) { opacity: .5; cursor: default; }
/* The (i): the shared 44px target and drawn thing (.ink-tap and .ink-x in the tokens' neon1.css), after its words by one step */
.n1-i { width: 44px; padding-left: var(--sp-2, .5rem); border-radius: var(--r-md, 8px); color: var(--accent, currentColor); text-align: left; cursor: pointer; }
/* A capital's height. All of its circle takes the pointer, not only the drawn lines */
.n1-i svg { --ink-h: 12px; border-radius: 50%; pointer-events: all; }
/* A finger gets the whole 44px. A mouse opens the note from the glyph alone, so the empty part doesn't look pressable */
@media (hover: hover) and (pointer: fine) { .n1-i { cursor: default; } .n1-i svg { cursor: pointer; } }
.n1-i[aria-expanded="true"] svg, .n1-i svg:hover { background: var(--accent-soft, rgb(0 0 0 / .06)); }
.n1-i:focus-visible { outline: 2px solid var(--focus, var(--accent, currentColor)); outline-offset: -2px; }
.n1-settings .n1-about { position: fixed; inset: auto; z-index: 2; box-sizing: border-box; width: min(17rem, calc(100vw - 1rem)); height: fit-content; margin: 0; padding: var(--sp-2, .5rem) var(--sp-3, .75rem); border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-left: 2px solid var(--accent, currentColor); border-radius: var(--r-md, 8px); background: var(--panel, #fff); box-shadow: var(--lift-float, 0 8px 24px rgb(0 0 0 / .3)); color: var(--text, inherit); font: 400 var(--fs-sm, .8125rem) / var(--lh-md) var(--sans, system-ui, sans-serif); letter-spacing: normal; text-align: left; }
.n1-settings .n1-about[hidden] { display: none; }
/* A note's last line, such as how long something is kept, in the theme's color */
.n1-settings .n1-about .n1-life { display: block; margin-top: var(--sp-1, .25rem); color: var(--accent, inherit); }
.n1-settings legend .n1-i { position: relative; z-index: 1; display: inline-block; margin: -14px 0; }
.n1-settings .n1-here { justify-content: flex-start; gap: 0; cursor: default; }
.n1-here > span { font-size: inherit; }
.n1-here > .n1-tap { margin-left: auto; cursor: pointer; }
.n1-here > .ink-row > label { cursor: pointer; }
.n1-use { position: relative; display: flex; align-items: baseline; justify-content: space-between; gap: var(--sp-3, .75rem); min-height: 45px; padding-top: var(--sp-3, .75rem); border-top: 1px solid var(--line, rgb(0 0 0 / .14)); cursor: pointer; }
/* A switch: the shared 44px target and drawn thing again, so it sits on the cut line with its words. .n1-on is one that is always on, with a lock in its knob */
.n1-tr svg { --ink-h: 26px; --ink-w: 44px; }
.n1-tr rect { fill: transparent; stroke: var(--line-strong, rgb(0 0 0 / .4)); }
.n1-tr circle { fill: var(--muted, #666); transition: transform var(--t-base, .15s) var(--ease, ease); }
.n1-tr g { color: var(--accent-ink, #fff); }
.n1-tr .n1-lock.n1-lock { fill: currentColor; stroke: none; }
.n1-use input:checked + .n1-tr rect, .n1-on rect { stroke: var(--accent, #000); fill: var(--accent-soft, rgb(0 0 0 / .08)); }
.n1-use input:checked + .n1-tr circle, .n1-on circle { transform: translateX(18px); fill: var(--accent, #000); }
@media (prefers-reduced-motion: reduce) { .n1-settings, .n1-settings::backdrop, .n1-tr circle { transition: none; } }
:root[data-motion="off"] .n1-settings, :root[data-motion="off"] .n1-settings::backdrop { transition: none; }
@media (max-width: 480px) { .n1-settings { width: round(down, calc(100vw - var(--sp-3, .75rem) * 2), 2px); max-height: round(down, 94dvh, 2px); } .n1-sw-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`;

const T = {
  settings: "settings", only: "use these settings only on", close: "close", theme: "theme", mode: "mode", light: "light", dark: "dark", system: "system",
  aboutCookies: "what this site keeps in your browser, and what it records about your visits", aboutTheme: "the colors and style of every page",
  aboutMode: "light or dark. System follows your device", aboutMotion: "animations and moving backgrounds. Reduced turns them off",
  aboutControls: "size of buttons, menus, and fields", aboutContent: "size of page text and pictures",
  aboutOnly: "keeps changes made here from following you to neon1's other apps",
  controls: "controls", content: "content", motion: "motion", full: "full", reduced: "reduced", cookies: "cookies", manage: "manage",
  unsaved: "this browser blocks storage, so these settings can't be saved. They last until you leave this page",
};
let sheet = null;
/* Keeps the page still behind an open panel on an iPhone or iPad. There, overflow: hidden on the page changes how tall Safari takes the
   screen to be behind its toolbar, so a page at its end was drawn a toolbar's height off until the panel had closed, then jumped. The page
   keeps its overflow, and a drag that nothing in the panel can use is stopped instead, as React Aria's usePreventScroll does.
   Everywhere else the class on <html> does it. It listens only while a panel is open, so the page's own scrolling never waits for it */
export const holdPage = (dialog) => {
  if (!globalThis.CSS?.supports?.("-webkit-touch-callout", "none")) return;   // CSS here is the panel's own styles
  const scrolls = (el) => { for (; el && el !== dialog; el = el.parentElement) if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true; return false; };
  const stop = (e) => {
    if (!e.cancelable || e.touches?.length > 1) return;
    if (dialog.contains(e.target) && (e.target.closest?.("input[type=range]") || scrolls(e.target))) return;
    e.preventDefault();
  };
  // On the document, and only while the panel is open: Safari doesn't count the dark area around a dialog as the dialog's own,
  // so a drag there never waits for the dialog's listeners
  const drags = ["touchmove", "wheel"], options = { passive: false, capture: true };
  let held = false;
  const sync = () => {
    if (held === dialog.open) return;
    held = dialog.open;
    for (const drag of drags) document[held ? "addEventListener" : "removeEventListener"](drag, stop, options);
  };
  new MutationObserver(sync).observe(dialog, { attributes: true, attributeFilter: ["open"] });
};
/* The title line of a panel: the title, and the X that closes it */
export const panelHead = (id, title, close) => `<div class="n1-settings-head ink-row"><h2 id="${id}">${title}</h2><button type="button" class="n1-settings-x ink-tap" aria-label="${close}"><svg class="ink-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
/* Said first in a panel whose choices this browser won't keep */
export const unsavedNote = (text) => `<p class="n1-unsaved" role="note">${text}</p>`;
/* The bar at a panel's other end, for the one thing that applies to all of it */
export const panelFoot = (html) => `<div class="n1-settings-foot">${html}</div>`;
const INFO = '<svg class="ink-x" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5.4" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M6 5.4v3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="6" cy="3.5" r=".8" fill="currentColor"/></svg>';
const SWITCH = '<svg class="ink-x" viewBox="0 0 44 26"><rect x=".5" y=".5" width="43" height="25" rx="12.5"/><circle cx="13" cy="13" r="9"/></svg>';
const LOCK = '<g transform="translate(25 7.15) scale(.6)"><rect class="n1-lock" x="4" y="8.5" width="12" height="8.5" rx="2"/><path d="M7 8.5V6.5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2"/></g>';
/* The (i) beside a label, and the note it opens; `id` is the note's */
export const infoButton = (id, label) => `<button type="button" class="n1-i ink-tap" aria-expanded="false" aria-controls="${id}" aria-label="${label}">${INFO}</button>`;
export const infoNote = (id, text) => `<p class="n1-about" id="${id}" hidden>${text}</p>`;
/* One box open at a time, floating so nothing in the panel moves. A mouse or the keyboard's focus opens it, a click or
   tap opens the same one and holds it, the pointer may rest on it, and Escape or a press elsewhere shuts it. Escape shuts
   it before it shuts the dialog. Returns closeAll() */
export const wireInfo = (root) => {
  // A product may write its own buttons and switches before this module has loaded; they get their drawing and description here
  for (const b of root.querySelectorAll(".n1-i")) { b.classList.add("ink-tap"); if (!b.firstChild) b.innerHTML = INFO; b.setAttribute("aria-describedby", b.getAttribute("aria-controls")); }
  for (const t of root.querySelectorAll(".n1-tr:empty")) { t.classList.add("ink-tap"); t.innerHTML = t.matches(".n1-on") ? SWITCH.replace("</svg>", `${LOCK}</svg>`) : SWITCH; }
  let open = null, held = false, timer = 0;
  const OPENER = ".n1-i, [data-n1-note]";
  // Only the (i) is a disclosure: a switch with a note of its own has no expanded state to say
  const expanded = (b, on) => { if (b.matches(".n1-i")) b.setAttribute("aria-expanded", String(on)); };
  const noteOf = (b) => root.querySelector(`[id="${b.getAttribute("aria-controls")}"]`);
  const floats = typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype;
  const within = (el) => !!open && !!el && (open.contains(el) || noteOf(open).contains(el));
  // What a mouse rests on to open and keep a note: an (i)'s glyph, not the empty rest of its 44px, or the whole of a locked switch
  const hovered = (el) => { const b = el?.closest?.(OPENER); return b && (!b.matches(".n1-i") || el.closest("svg")) ? b : null; };
  const rests = (el) => !!open && !!el && (hovered(el) === open || noteOf(open).contains(el));
  const hide = () => {
    clearTimeout(timer);
    if (!open) return;
    const note = noteOf(open);
    expanded(open, false);
    if (floats && note.matches(":popover-open")) note.hidePopover();
    note.hidden = true;
    open = null; held = false;
  };
  // Close under its (i)'s glyph, so a mouse reaches it before it shuts, yet clear of the row's own switch; or over it
  // where the screen or the panel ends first; and always inside the panel's padding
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
    const glyph = (b.querySelector("svg") || b).getBoundingClientRect(), under = glyph.bottom + 10;
    note.style.top = `${under + note.offsetHeight > Math.min(top + height, panel.bottom) - 8 ? Math.max(top + 8, glyph.top - note.offsetHeight - 10) : under}px`;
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
    const b = hovered(e.target);
    if (b) show(b); else if (rests(e.target)) clearTimeout(timer);
  });
  root.addEventListener("pointerout", (e) => {
    if (e.pointerType !== "mouse" || held || !rests(e.target) || rests(e.relatedTarget)) return;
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

// The step a panel takes back is its own, not a move between pages: the page under it must not hear it, or its Back and
// Forward scroll memory "restores" an older spot and the visitor is thrown up the page (to the very top, where a product
// keeps the spot only when a page is left). A capture listener on window runs before the page's own popstate listeners.
// `entry` is the panel's key in history.state; `ours()` says whether this popstate takes that entry off the same address
export const quietStep = (ours) => addEventListener("popstate", (e) => {
  if (!ours()) return;
  e.stopImmediatePropagation();
  document.dispatchEvent(new CustomEvent("n1:panel-step"));
}, true);

export class N1Settings extends HTMLElement {
  connectedCallback() {
    if (this.dialog) return;
    installPanelStyles();
    this.lc = this.hasAttribute("lowercase");
    this.product = this.getAttribute("product") || "site";
    this.label = this.getAttribute("label") || LABELS[this.product] || this.product;
    this.prefs ||= createPrefs({ product: this.product });
    if (!this.prefs.__watched) watch(this.prefs);
    this.extras = [...this.querySelectorAll("[data-n1-settings-row]")];
    this.id0 = `n1s${++uid}`;
    this.dialog = document.createElement("dialog");
    // The dialog holds still while a slider moves: it takes neither size (tokens: [data-scale-exempt])
    this.dialog.setAttribute("data-scale-exempt", "");
    this.dialog.className = "n1-settings";
    // Where its words start with a capital, what stands beside them is centered on the capitals (tokens: "The cut line")
    if (!this.lc) this.dialog.style.setProperty("--cut", ".5cap");
    this.dialog.setAttribute("aria-labelledby", `${this.id0}-t`);
    this.dialog.tabIndex = -1;
    this.append(this.dialog);
    this.closeInfo = wireInfo(this.dialog);
    holdPage(this.dialog);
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
    // Back while the panel is open, or the step the panel itself takes back after closing
    quietStep(() => {
      const open = this.dialog.open && this.#pushed && !history.state?.n1s, own = this.#back;
      if ((!open && !own) || location.href !== this.#at) return false;
      this.#back = false;
      if (open) { this.#viaBack = true; this.dialog.classList.remove("n1-shown"); this.dialog.close(); }
      return true;
    });
    this.hidden = false;
  }
  disconnectedCallback() { document.removeEventListener("click", this.#opener); this.unsub?.(); }

  #opener; #at = ""; #back = false; #closing = false; #from = null; #viaBack = false; #pushed = false;
  t(k) { return this.lc ? T[k] : cap(T[k]); }
  // A product that calls these something else says so with `noun` ("preferences"), which is then the whole title
  title() { const t = this.getAttribute("noun") || `${this.label} ${T.settings}`; return this.lc ? t : cap(t); }
  only() { const t = this.getAttribute("noun") ? T.only.replace(T.settings, this.getAttribute("noun")) : T.only; return this.lc ? t : cap(t); }

  #build() {
    const id = this.id0, t = (k) => this.t(k);
    const half = (n, mode) => `<span class="n1-pv"${PAIRS[n].effects ? ` data-fx="${PAIRS[n].effects}"` : ""} data-pv="${n}.${mode}"><span class="n1-pv-bar"></span><span class="n1-pv-card"><b>Aa</b><i></i><u></u></span></span>`;
    const sw = THEMES.map((n) => `<label class="n1-sw"><input type="radio" name="${id}-theme" value="${n}"><span class="n1-chip" aria-hidden="true">${half(n, "light")}${half(n, "dark")}</span><span>${this.lc ? PAIRS[n].label : cap(PAIRS[n].label)}</span></label>`).join("");
    // A label with its (i), and the note that opens. Every group has one
    const label = (name, key = name) => `${t(name)}${infoButton(`${id}-about-${key}`, `about ${t(name)}`)}`;
    const about = (name, key = name) => infoNote(`${id}-about-${key}`, sentence(T[`about${cap(name)}`]));
    const slider = (key, name, steps, min, max, step) => `<fieldset><legend>${label(name, key)}<span class="n1-scale-val" data-n1-val="${key}"></span></legend>${about(name, key)}<div class="n1-range"><input type="range" name="${id}-${key}" min="${min}" max="${max}" step="${step}" aria-label="${t(name)}"><div class="n1-ticks" aria-hidden="true">${steps.map((v, i) => `<i${v % 50 === 0 ? ' class="long"' : ""} data-pos="${(i / (steps.length - 1) * 100).toFixed(4)}"></i>`).join("")}</div></div></fieldset>`;
    const seg = (name, items) => `<div class="n1-seg">${items.map(([v, l]) => `<label><input type="radio" name="${id}-${name}" value="${v}"><span>${l}</span></label>`).join("")}</div>`;
    this.dialog.innerHTML = `
      ${panelHead(`${id}-t`, this.title(), t("close"))}
      <div class="n1-settings-body">
        ${storageBlocked() && !navigator.cookieEnabled ? unsavedNote(sentence(T.unsaved)) : ""}
        ${this.hasAttribute("cookies") ? `<div class="n1-row"><span class="n1-label ink-row"><span>${t("cookies")}</span>${infoButton(`${id}-about-cookies`, `about ${t("cookies")}`)}</span>${about("cookies")}<button type="button" class="n1-btn" data-n1-cookies aria-label="${t("manage")} ${T.cookies}">${t("manage")}</button></div>` : ""}
        <fieldset><legend>${label("theme")}</legend>${about("theme")}<div class="n1-sw-grid">${sw}</div></fieldset>
        <fieldset><legend>${label("mode")}</legend>${about("mode")}${seg("mode", [["light", t("light")], ["dark", t("dark")], ["system", t("system")]])}</fieldset>
        ${slider("scale", "controls", SCALES, SCALE_MIN, SCALE_MAX, SCALE_STEP)}
        ${slider("content", "content", CONTENTS, CONTENT_MIN, CONTENT_MAX, CONTENT_STEP)}
        <fieldset><legend>${label("motion")}</legend>${about("motion")}${seg("motion", [["full", t("full")], ["reduced", t("reduced")]])}</fieldset>
        <div class="n1-extras"></div>
      </div>
      ${panelFoot(`<div class="n1-use n1-here"><span class="ink-row"><label for="${id}-here">${this.only()} ${this.label}</label>${infoButton(`${id}-about-here`, `about ${this.only()} ${this.label}`)}</span><label class="n1-tap"><input type="checkbox" id="${id}-here" name="${id}-here"><span class="n1-tr ink-tap" aria-hidden="true">${SWITCH}</span></label></div>${infoNote(`${id}-about-here`, sentence(T.aboutOnly))}`)}`;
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
    this.#at = location.href;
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
    if (back) requestAnimationFrame(() => setTimeout(() => { this.#back = true; history.back(); }, 0));
    const f = this.#from; this.#from = null;
    if (f && f.isConnected) f.focus({ preventScroll: true });
    this.dispatchEvent(new CustomEvent("n1:settings-close", { bubbles: true }));
  }
}

export function defineSettings() { if (typeof customElements !== "undefined" && !customElements.get("n1-settings")) customElements.define("n1-settings", N1Settings); }
defineSettings();

// packages/ui/src/settings.js - <n1-settings>, the one settings dialog for every neon1 product (framework-free, so the plain-JS
// site and the React portals share it). Rows: theme (swatch grid, each showing its light and dark side), mode, size, motion,
// cookies, and "use here only" (the per-product override, see prefs.js). A portal adds rows of its own by putting elements with
// data-n1-settings-row inside the tag.
//
// Use:  <n1-settings product="site" lowercase cookies></n1-settings>
//       <button class="n1-settings-btn" data-n1-settings-open aria-label="settings">…gear…</button>      (gearSvg())
// Any element with data-n1-settings-open opens it. The cookie row's button fires "n1:settings-cookies" on the document;
// the product listens and opens its own consent choices.
// Prior art: the native <dialog> modal pattern (focus held inside, Escape, inert page) as in Radix Dialog; GitHub's appearance
// panel (a swatch per theme); Linear's single preferences surface. The title carries an edge-to-edge rule, targets are 44px
// and inputs 16px so a phone never zooms.

import { PAIRS, THEMES, SCALES } from "./pairs.js";
import { createPrefs, watch } from "./prefs.js";

export const gearSvg = () => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';

const CSS = `
html.n1-settings-open { overflow: hidden; }
.n1-settings { box-sizing: border-box; width: min(30rem, calc(100vw - var(--sp-4, 1rem) * 2)); max-height: min(92dvh, 44rem); margin: auto; padding: 0; border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-radius: var(--glass-r, 8px); background: var(--panel, #fff); color: var(--text, #111); overflow: hidden; font: var(--fs-ui, .875rem) / 1.4 var(--sans, system-ui, sans-serif); }
.n1-settings[open] { display: flex; flex-direction: column; }
.n1-settings::backdrop { background: rgb(0 0 0 / .55); }
.n1-settings * { box-sizing: border-box; }
.n1-settings:focus { outline: none; }
.n1-settings-head { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3, .75rem); padding: var(--sp-2, .5rem) var(--sp-2, .5rem) var(--sp-2, .5rem) var(--pad-card, 1rem); border-bottom: 1px solid var(--line, rgb(0 0 0 / .14)); }
.n1-settings-head h2 { margin: 0; padding-top: 1px; font-size: var(--fs-md, .9375rem); font-weight: 650; color: var(--text, inherit); }
.n1-settings-x { display: inline-grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: var(--r-pill, 999px); background: transparent; color: var(--text, inherit); cursor: pointer; }
.n1-settings-x:hover { background: var(--accent-soft, rgb(0 0 0 / .06)); color: var(--accent, inherit); }
.n1-settings-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: var(--pad-card, 1rem); display: grid; gap: var(--sp-5, 1.5rem); }
.n1-settings fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
.n1-settings legend { float: left; width: 100%; padding: 0; margin: 0 0 var(--sp-2, .5rem); font-size: var(--fs-xs, .75rem); font-weight: 600; color: var(--muted, inherit); letter-spacing: .02em; }
.n1-settings legend + * { clear: both; }
.n1-settings input[type=radio], .n1-settings input[type=checkbox] { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; }
.n1-sw-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-2, .5rem); }
.n1-sw { position: relative; display: grid; gap: var(--sp-1, .25rem); justify-items: center; padding: var(--sp-2, .5rem); min-height: 44px; border: 1px solid var(--line, rgb(0 0 0 / .14)); border-radius: var(--glass-r, 8px); cursor: pointer; font-size: var(--fs-sm, .8125rem); color: var(--text, inherit); }
.n1-sw:hover { border-color: var(--accent, currentColor); }
.n1-sw:has(input:checked) { border-color: var(--accent, currentColor); box-shadow: 0 0 0 1px var(--accent, currentColor); }
.n1-sw:has(input:focus-visible), .n1-seg label:has(input:focus-visible), .n1-use:has(input:focus-visible) { outline: 2px solid var(--focus, var(--accent, currentColor)); outline-offset: 2px; }
.n1-chip { display: grid; grid-template-columns: 1fr 1fr; width: 100%; height: 2.5rem; overflow: hidden; border-radius: calc(var(--glass-r, 8px) - 2px); border: 1px solid var(--line, rgb(0 0 0 / .14)); }
.n1-chip i { display: grid; place-items: center; background: var(--g); color: var(--k); font: 700 var(--fs-xs, .75rem) / 1 var(--sans, system-ui, sans-serif); font-style: normal; position: relative; }
.n1-chip i::after { content: ""; position: absolute; left: 20%; right: 20%; bottom: 6px; height: 3px; border-radius: 2px; background: var(--a); }
.n1-seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-radius: var(--glass-r, 8px); overflow: hidden; }
.n1-seg label { display: grid; place-items: center; min-height: 44px; padding: 0 var(--sp-3, .75rem); cursor: pointer; font-size: var(--fs-ui, .875rem); color: var(--text, inherit); }
.n1-seg label > span { padding-top: 1px; }
.n1-seg label + label { border-left: 1px solid var(--line, rgb(0 0 0 / .14)); }
.n1-seg label:hover { background: var(--accent-soft, rgb(0 0 0 / .06)); }
.n1-seg label:has(input:checked) { background: var(--accent, #000); color: var(--accent-ink, #fff); font-weight: 600; }
.n1-row { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3, .75rem); min-height: 44px; }
.n1-row > span { font-size: var(--fs-ui, .875rem); }
.n1-btn { min-height: 44px; padding: 0 var(--sp-4, 1rem); border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-radius: var(--glass-r, 8px); background: transparent; color: var(--accent, inherit); font: 600 var(--fs-sm, .8125rem) var(--sans, system-ui, sans-serif); cursor: pointer; }
.n1-btn:hover { background: var(--accent-soft, rgb(0 0 0 / .06)); border-color: var(--accent, currentColor); }
.n1-use { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3, .75rem); min-height: 44px; padding-top: var(--sp-3, .75rem); border-top: 1px solid var(--line, rgb(0 0 0 / .14)); cursor: pointer; }
.n1-use .n1-tr { position: relative; flex: none; width: 44px; height: 26px; border: 1px solid var(--line-strong, rgb(0 0 0 / .4)); border-radius: 13px; background: transparent; }
.n1-use .n1-tr::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: var(--muted, #666); transition: translate var(--t-base, .15s) var(--ease, ease); }
.n1-use input:checked + .n1-tr { border-color: var(--accent, #000); background: var(--accent-soft, rgb(0 0 0 / .08)); }
.n1-use input:checked + .n1-tr::after { translate: 18px 0; background: var(--accent, #000); }
@media (prefers-reduced-motion: reduce) { .n1-use .n1-tr::after { transition: none; } }
@media (max-width: 480px) { .n1-settings { width: calc(100vw - var(--sp-3, .75rem) * 2); max-height: 94dvh; } .n1-sw-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`;

const T = {
  settings: "settings", close: "close", theme: "theme", mode: "mode", light: "light", dark: "dark", system: "system",
  size: "size", motion: "motion", full: "full", reduced: "reduced", cookies: "cookies", manage: "manage", here: "use here only",
};
let sheet = null;
const install = () => {
  if (sheet) return;
  try { sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; }
  catch { const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); sheet = s; }
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
let uid = 0;

export class N1Settings extends HTMLElement {
  connectedCallback() {
    if (this.dialog) return;
    install();
    this.lc = this.hasAttribute("lowercase");
    this.product = this.getAttribute("product") || "site";
    this.prefs ||= createPrefs({ product: this.product });
    if (!this.prefs.__watched) { watch(this.prefs); this.prefs.__watched = true; }
    this.extras = [...this.querySelectorAll("[data-n1-settings-row]")];
    this.id0 = `n1s${++uid}`;
    this.dialog = document.createElement("dialog");
    this.dialog.className = "n1-settings";
    this.dialog.setAttribute("aria-labelledby", `${this.id0}-t`);
    this.dialog.tabIndex = -1;
    this.append(this.dialog);
    this.dialog.addEventListener("close", () => this.#closed());
    this.dialog.addEventListener("click", (e) => { if (e.target === this.dialog) this.close(); });
    this.dialog.addEventListener("change", (e) => this.#changed(e));
    this.dialog.addEventListener("click", (e) => { if (e.target.closest?.(".n1-settings-x")) this.close(); if (e.target.closest?.("[data-n1-cookies]")) document.dispatchEvent(new CustomEvent("n1:settings-cookies")); });
    this.unsub = this.prefs.subscribe(() => { if (this.dialog.open) this.#sync(); });
    this.#opener = (e) => { const b = e.target.closest?.("[data-n1-settings-open]"); if (b) { e.preventDefault(); this.open(b); } };
    document.addEventListener("click", this.#opener);
    this.#pop = () => { if (this.dialog.open && !history.state?.n1s) { this.#viaBack = true; this.dialog.close(); } };
    addEventListener("popstate", this.#pop);
    this.hidden = false;
  }
  disconnectedCallback() { document.removeEventListener("click", this.#opener); removeEventListener("popstate", this.#pop); this.unsub?.(); }

  #opener; #pop; #from = null; #viaBack = false; #pushed = false;
  t(k) { return this.lc ? T[k] : cap(T[k]); }

  #build() {
    const id = this.id0, t = (k) => this.t(k);
    const sw = THEMES.map((n) => { const p = PAIRS[n], L = p.light, D = p.dark;
      return `<label class="n1-sw"><input type="radio" name="${id}-theme" value="${n}"><span class="n1-chip" aria-hidden="true"><i data-g="${L.ground}" data-k="${L.ink}" data-a="${L.accent}">Aa</i><i data-g="${D.ground}" data-k="${D.ink}" data-a="${D.accent}">Aa</i></span><span>${this.lc ? p.label : cap(p.label)}</span></label>`; }).join("");
    const seg = (name, items) => `<div class="n1-seg">${items.map(([v, l]) => `<label><input type="radio" name="${id}-${name}" value="${v}"><span>${l}</span></label>`).join("")}</div>`;
    this.dialog.innerHTML = `
      <div class="n1-settings-head"><h2 id="${id}-t">${t("settings")}</h2><button type="button" class="n1-settings-x" aria-label="${t("close")}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <div class="n1-settings-body">
        <fieldset><legend>${t("theme")}</legend><div class="n1-sw-grid">${sw}</div></fieldset>
        <fieldset><legend>${t("mode")}</legend>${seg("mode", [["light", t("light")], ["dark", t("dark")], ["system", t("system")]])}</fieldset>
        <fieldset><legend>${t("size")}</legend>${seg("scale", SCALES.map((s) => [s, `${s}%`]))}</fieldset>
        <fieldset><legend>${t("motion")}</legend>${seg("motion", [["full", t("full")], ["reduced", t("reduced")]])}</fieldset>
        ${this.hasAttribute("cookies") ? `<div class="n1-row"><span>${t("cookies")}</span><button type="button" class="n1-btn" data-n1-cookies>${t("manage")}</button></div>` : ""}
        <div class="n1-extras"></div>
        <label class="n1-use"><span>${t("here")}</span><input type="checkbox" name="${id}-here"><span class="n1-tr" aria-hidden="true"></span></label>
      </div>`;
    // Set through CSSOM, not style attributes, so a strict style-src policy allows the swatch colors
    for (const i of this.dialog.querySelectorAll(".n1-chip i")) for (const k of ["g", "k", "a"]) i.style.setProperty(`--${k}`, i.dataset[k]);
    const host = this.dialog.querySelector(".n1-extras");
    if (this.extras.length) for (const e of this.extras) host.append(e); else host.remove();
  }
  #sync() {
    const r = this.prefs.get(), id = this.id0, q = (n, v) => this.dialog.querySelector(`input[name="${id}-${n}"][value="${v}"]`);
    for (const [n, v] of [["theme", r.theme], ["mode", r.mode], ["scale", r.scale], ["motion", r.motion]]) { const el = q(n, v); if (el) el.checked = true; }
    this.dialog.querySelector(`input[name="${id}-here"]`).checked = this.prefs.isOverride();
  }
  #changed(e) {
    const el = e.target, id = this.id0;
    if (!(el instanceof HTMLInputElement)) return;
    if (el.name === `${id}-here`) { this.prefs.setOverride(el.checked); this.#sync(); return; }
    const key = el.name.slice(id.length + 1);
    if (!["theme", "mode", "scale", "motion"].includes(key)) return;
    this.prefs.set({ [key]: key === "scale" ? Number(el.value) : el.value });
  }

  open(from) {
    if (!this.dialog) return;
    if (!this.dialog.firstChild) this.#build();
    this.#from = from || document.activeElement;
    this.#sync();
    if (!this.dialog.open) this.dialog.showModal();
    document.documentElement.classList.add("n1-settings-open");
    // Back closes it on a phone: the dialog takes one history entry while it is open
    try { history.pushState({ ...(history.state || {}), n1s: 1 }, ""); this.#pushed = true; } catch { this.#pushed = false; }
    // The dialog itself takes focus, so a screen reader reads its title and no control shows a ring before a key is pressed
    this.dialog.focus({ preventScroll: true });
    this.dispatchEvent(new CustomEvent("n1:settings-open", { bubbles: true }));
  }
  close() { if (this.dialog?.open) this.dialog.close(); }
  #closed() {
    document.documentElement.classList.remove("n1-settings-open");
    const back = this.#pushed && !this.#viaBack && history.state?.n1s;
    this.#pushed = false; this.#viaBack = false;
    if (back) history.back();
    const f = this.#from; this.#from = null;
    if (f && f.isConnected) f.focus({ preventScroll: true });
    this.dispatchEvent(new CustomEvent("n1:settings-close", { bubbles: true }));
  }
}

export function defineSettings() { if (typeof customElements !== "undefined" && !customElements.get("n1-settings")) customElements.define("n1-settings", N1Settings); }
defineSettings();

// packages/ui/src/prefs.js - One preference record for every neon1 product (site, 1NEON, admin, Bright): theme pair, mode, size, motion.
//
// Storage, in two layers:
//   shared    the n1_look cookie on Domain=neon1.tech ("theme.mode.scale.motion", for example "harbor.dark.112.f"), mirrored in
//             localStorage "neon1.prefs" where the cookie can't reach (localhost). It applies everywhere by default. The first two
//             segments are what the site's older "family.mode" cookie held, so a theme chosen here still reads there.
//   override  localStorage "neon1.prefs.<product>": when it exists, that product ignores the shared record and keeps its own.
//             Turning the override off deletes it, and the product is back on the shared default. A change made while no override
//             exists writes the shared record. Cookie consent is its own shared choice and never part of either.
// The older keys neon1.style (sentinel|matrix) and neon1.mode (light|dark) are still written, so a page that has not moved to this
// module still follows. Prior art: GitHub appearance (single theme or follow the system, day and night themes), VS Code (preferred
// light and dark theme), Radix Themes (appearance and scaling on one root), Linear preferences (one surface for all of it).

import { THEMES, MODES, MOTIONS, EFFECTS, RULED, snapScale, snapContent } from "./look.js";
import { encodeKeeps, reconcileKeeps, stampKeeps } from "./privacy-state.js";

export const COOKIE = "n1_look";
export const SHARED_KEY = "neon1.prefs";
export const EVENT = "n1:prefs";
export const DEFAULTS = Object.freeze({ theme: "sentinel", mode: "light", scale: 100, content: 100, motion: "full" });

// Two essential things a person can switch off in the privacy panel: "sessions" (staying signed in) and "preferences"
// (display settings). The choice is a small cookie every neon1 host and the sign-in server read, mirrored in localStorage.
// With preferences off, nothing about the display outlives the tab: it goes to sessionStorage, and no cookie is written.
export const KEEP_COOKIE = "n1_keep";
export const KEEP_KEY = "neon1.privacy.keep"; // gitleaks:allow a setting's name
/** The keys that hold how things look; with preferences off they go to sessionStorage (displayStore) */
export const DISPLAY = /^(neon1\.(prefs(\..+)?|theme(\..+)?|style|mode|rain|fill\.view|pill\.last)$|1neon\.(motion$|projects\.view|homeBoxes\.)|work-layout:|lens:)/;
const CODES = { sessions: "s", preferences: "p" };

function kept(g) {
  let cookie = null, local = null;
  try { cookie = /(?:^|;\s*)n1_keep=([^;]*)/.exec(g.document.cookie || "")?.[1] ?? null; } catch { /* blocked */ }
  try { local = g.localStorage.getItem(KEEP_KEY); } catch { /* blocked */ }
  const record = reconcileKeeps(cookie, local), value = encodeKeeps(record);
  if (cookie !== null || local !== null) {
    if (cookie !== value) try { g.document.cookie = `${KEEP_COOKIE}=${value}; Path=/; Max-Age=34560000; SameSite=Lax${parentDomain(g)}`; } catch { /* blocked */ }
    if (local !== value) try { g.localStorage.setItem(KEEP_KEY, value); } catch { /* blocked */ }
  }
  return record.value;
}

/** Whether "sessions" or "preferences" is still on */
export const keeps = (part, g = globalThis) => { const value = kept(g); return value === "on" || !value.includes(CODES[part]); };

/** Where display settings are kept: this browser, or with preferences off only this tab */
export const displayStore = (g = globalThis) => (keeps("preferences", g) ? g.localStorage : g.sessionStorage);

const parentDomain = (g) => { const host = g.location?.hostname || ""; return host === "neon1.tech" || host.endsWith(".neon1.tech") ? "; Domain=neon1.tech; Secure" : ""; };

/** Switch one of them. Preferences off moves the saved display settings into this tab and deletes them from the browser */
export function setKeeps(part, on, g = globalThis) {
  const prior = (() => {
    let cookie = null, local = null;
    try { cookie = /(?:^|;\s*)n1_keep=([^;]*)/.exec(g.document.cookie || "")?.[1] ?? null; } catch { /* blocked */ }
    try { local = g.localStorage.getItem(KEEP_KEY); } catch { /* blocked */ }
    return reconcileKeeps(cookie, local);
  })();
  const sharedLook = (() => { try { const m = /(?:^|;\s*)n1_look=([^;]*)/.exec(g.document.cookie || ""); return m && parse(m[1]); } catch { return null; } })();
  const off = Object.keys(CODES).filter((name) => (name === part ? !on : prior.value !== "on" && prior.value.includes(CODES[name]))).map((name) => CODES[name]).join("") || "on";
  const saved = encodeKeeps(stampKeeps(off, prior));
  try { g.document.cookie = `${KEEP_COOKIE}=${saved}; Path=/; Max-Age=34560000; SameSite=Lax${parentDomain(g)}`; } catch { /* blocked */ }
  try { g.localStorage.setItem(KEEP_KEY, saved); } catch { /* blocked: the cookie holds it */ }
  if (part !== "preferences") return;
  try {
    const [from, to] = on ? [g.sessionStorage, g.localStorage] : [g.localStorage, g.sessionStorage];
    if (!on && sharedLook) to.setItem(SHARED_KEY, JSON.stringify(sharedLook));
    for (const key of Array.from({ length: from.length }, (_, i) => from.key(i)).filter((k) => DISPLAY.test(k))) {
      if (!(key === SHARED_KEY && !on && sharedLook)) to.setItem(key, from.getItem(key));
      from.removeItem(key);
    }
  } catch { /* storage blocked: there is nothing saved to move */ }
  if (!on) try { for (const domain of ["", parentDomain(g)]) g.document.cookie = `${COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${domain}`; } catch { /* blocked */ }
  if (on) {
    try {
      let rec = null;
      const saved = g.localStorage.getItem(SHARED_KEY);
      if (saved) rec = JSON.parse(saved);
      if (!rec) {
        const style = g.localStorage.getItem("neon1.style"), mode = g.localStorage.getItem("neon1.mode");
        if (style || mode) rec = { theme: style === "matrix" || style === "stylized" ? "matrix" : "sentinel", mode: mode === "dark" ? "dark" : "light" };
      }
      if (rec) g.document.cookie = `${COOKIE}=${serialize(clean(rec))}; Path=/; Max-Age=34560000; SameSite=Lax${parentDomain(g)}`;
    } catch { /* unavailable storage leaves this tab's saved look intact */ }
  }
}

const MOTION_CODE = { full: "f", reduced: "r" };
const CODE_MOTION = { f: "full", r: "reduced" };

/** A record cleaned up: anything outside the allowed values falls back to the default */
export function clean(rec = {}) {
  return {
    theme: THEMES.includes(rec.theme) ? rec.theme : DEFAULTS.theme,
    mode: MODES.includes(rec.mode) ? rec.mode : DEFAULTS.mode,
    scale: rec.scale === undefined || rec.scale === null || rec.scale === "" ? DEFAULTS.scale : snapScale(rec.scale),
    content: rec.content === undefined || rec.content === null || rec.content === "" ? DEFAULTS.content : snapContent(rec.content),
    motion: MOTIONS.includes(rec.motion) ? rec.motion : DEFAULTS.motion,
  };
}

// The sizes in the cookie: 3 digits for a whole percent (050, 100, 150); an older half step (0875, 1125) still parses, 4 digits in tenths. Content follows as ".c" and 3 digits, only when it is not 100
const scaleCode = (n) => (Number.isInteger(n) ? String(n).padStart(3, "0") : String(Math.round(n * 10)).padStart(4, "0"));
const codeScale = (c) => (c.length === 4 ? Number(c) / 10 : Number(c));

/** "harbor.dark.112.r" -> a record; the older "sentinel.light" form still parses. Null when the text is not a record */
export function parse(text) {
  const m = /^([a-z]+)\.(light|dark|system)(?:\.(\d{3,4}))?(?:\.([fr]))?(?:\.c(\d{3}))?$/.exec(text || "");
  if (!m || !THEMES.includes(m[1])) return null;
  return clean({ theme: m[1], mode: m[2], scale: m[3] ? codeScale(m[3]) : 100, motion: CODE_MOTION[m[4]] || "full", content: m[5] ? Number(m[5]) : 100 });
}
export const serialize = (rec) => { const r = clean(rec); return `${r.theme}.${r.mode}.${scaleCode(r.scale)}.${MOTION_CODE[r.motion]}${r.content === 100 ? "" : `.c${String(r.content).padStart(3, "0")}`}`; };

/** What the page paints for a record: the structure (sentinel or matrix), dark or light, the theme palette (every theme is one), motion, size */
export function resolve(rec, systemDark) {
  const r = clean(rec);
  const dark = r.mode === "dark" || (r.mode === "system" && !!systemDark);
  const pair = r.theme;
  return { style: r.theme === "matrix" ? "matrix" : "sentinel", effects: EFFECTS[r.theme] || null, rule: RULED.includes(r.theme), dark, pair, scale: r.scale, content: r.content, reduced: r.motion === "reduced", theme: r.theme };
}

const same = (a, b) => a.theme === b.theme && a.mode === b.mode && a.scale === b.scale && a.content === b.content && a.motion === b.motion;

function browserEnv() {
  const g = globalThis;
  const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };
  // Where storage is blocked, the page's own theme script reads what was picked here, and the other way around
  const mem = (g.neon1Memory ||= new Map());
  return {
    host: () => g.location?.hostname || "",
    cookie: () => (keeps("preferences", g) ? safe(() => g.document.cookie, "") : ""),
    setCookie: (s) => { try { if (keeps("preferences", g)) g.document.cookie = s; } catch { /* blocked */ } },
    get: (k) => (mem.has(k) ? mem.get(k) : safe(() => displayStore(g).getItem(k), null)),
    set: (k, v) => { try { displayStore(g).setItem(k, v); mem.delete(k); } catch { mem.set(k, v); } },
    del: (k) => { mem.delete(k); safe(() => displayStore(g).removeItem(k)); },
    systemDark: () => !!g.matchMedia?.("(prefers-color-scheme: dark)").matches,
    systemReduced: () => !!g.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    root: () => g.document?.documentElement,
    emit: (name, detail) => g.dispatchEvent?.(new g.CustomEvent(name, { detail })),
  };
}

/** The preference store for one product. `env` is replaceable for tests */
export function createPrefs({ product = "site", env = browserEnv() } = {}) {
  const OWN = `${SHARED_KEY}.${product}`;
  const listeners = new Set();
  let start = null;

  const cookieRecord = () => { const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]*)`).exec(env.cookie()); return m ? parse(m[1]) : null; };
  const legacyRecord = () => {
    const style = env.get("neon1.style"), mode = env.get("neon1.mode");
    if (!style && !mode) return null;
    return clean({ theme: style === "matrix" || style === "stylized" ? "matrix" : "sentinel", mode: mode === "dark" ? "dark" : "light" });
  };
  const mirrorRecord = () => { try { const j = JSON.parse(env.get(SHARED_KEY) || "null"); return j ? clean(j) : null; } catch { return null; } };
  const shared = () => cookieRecord() || mirrorRecord() || legacyRecord() || { ...DEFAULTS };
  const ownRecord = () => { try { const j = JSON.parse(env.get(OWN) || "null"); return j ? clean(j) : null; } catch { return null; } };

  function writeShared(rec) {
    const host = env.host();
    const parent = host === "neon1.tech" || host.endsWith(".neon1.tech") ? "; Domain=neon1.tech; Secure" : "";
    env.setCookie(`${COOKIE}=${serialize(rec)}; Path=/; Max-Age=34560000; SameSite=Lax${parent}`);
    env.set(SHARED_KEY, JSON.stringify(rec));
    // The keys older pages read; a "system" mode is written as what the device shows now
    env.set("neon1.style", rec.theme === "matrix" ? "matrix" : "sentinel");
    env.set("neon1.mode", resolve(rec, env.systemDark()).dark ? "dark" : "light");
    env.set("neon1.theme.shared", "1");
  }

  const api = {
    product,
    /** The record this product shows: its own when it has an override, else the shared one */
    get: () => ownRecord() || clean(start && !api.hasRecord() ? { ...shared(), ...start() } : shared()),
    /** Whether a choice was ever saved for this product (its own record, the shared cookie, or the mirror); false means nothing was chosen yet */
    hasRecord: () => ownRecord() !== null || cookieRecord() !== null || mirrorRecord() !== null,
    /** For a product that shows an account's or its own look until a choice is saved: `look()` returns that { theme, mode }. Settings then
     *  opens on it, and the first change saves it with what was changed, so moving a size never changes the theme.
     *  Give the dialog this store too: `dialog.prefs = prefs`, before it joins the page */
    startFrom(look) { start = look; },
    /** Whether this product has its own record ("use here only") */
    isOverride: () => ownRecord() !== null,
    /** Change some fields. With an override on this writes the product's record; otherwise the shared one */
    set(patch) {
      const next = clean({ ...api.get(), ...patch });
      if (api.isOverride()) env.set(OWN, JSON.stringify(next)); else writeShared(next);
      api.apply();
      return next;
    },
    /** "Use here only": on copies what is showing into this product's own record; off deletes it, back to the shared default */
    setOverride(on) {
      if (on === api.isOverride()) return;
      if (on) env.set(OWN, JSON.stringify(api.get())); else env.del(OWN);
      api.apply();
    },
    /** What to paint now, with the system's own dark setting read for mode "system" */
    resolved: () => resolve(api.get(), env.systemDark()),
    /** Set the attributes a theme and the size need on the root: data-pair, data-pair-mode, data-effects, data-motion, --ctl-user.
     *  The structure (sentinel or matrix) and light or dark stay with the product's own engine, which listens for EVENT. */
    apply() {
      const r = api.resolved(), root = env.root();
      if (root) {
        if (r.pair) { root.setAttribute("data-pair", r.pair); root.setAttribute("data-pair-mode", r.dark ? "dark" : "light"); }
        else { root.removeAttribute("data-pair"); root.removeAttribute("data-pair-mode"); }
        // The opt-in effects layer (rain, rabbit, neon glow, mono type): a theme turns it on, the palette alone never changes layout
        // A theme that draws the quiet accent blend (bar underline, card title rule, primary button) marks the root; the stylesheet reads the mark, not the name
        if (r.rule) root.setAttribute("data-rule", "blend"); else root.removeAttribute("data-rule");
        if (r.effects) root.setAttribute("data-effects", r.effects); else root.removeAttribute("data-effects");
        root.style.setProperty("--ctl-user", String(r.scale / 100));
        root.setAttribute("data-ctl-scale", String(r.scale));
        root.style.setProperty("--content-user", String(r.content / 100));
        root.setAttribute("data-content-scale", String(r.content));
        if (r.reduced) root.setAttribute("data-motion", "off"); else if (root.getAttribute("data-motion") === "off") root.removeAttribute("data-motion");
      }
      for (const cb of listeners) cb(r);
      env.emit(EVENT, r);
      return r;
    },
    /** Call cb on every change here or elsewhere (other tabs, the cookie changed on another host, the system's dark setting) */
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
  return api;
}

/** Wire a store to the page's own change sources: other tabs, a tab brought forward, Back restoring a page, the system setting */
export function watch(prefs, g = globalThis) {
  prefs.__watched = true; // Settings, handed the same store, doesn't watch it a second time
  let last = serialize(prefs.get()) + prefs.isOverride();
  const again = () => { const now = serialize(prefs.get()) + prefs.isOverride(); if (now !== last) { last = now; prefs.apply(); } };
  g.addEventListener("storage", again);
  g.addEventListener("pageshow", (e) => { if (e.persisted) { last = ""; again(); } });
  g.document?.addEventListener("visibilitychange", () => { if (g.document.visibilityState === "visible") again(); });
  g.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", () => { if (prefs.get().mode === "system") prefs.apply(); });
  return again;
}

export { same };

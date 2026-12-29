// packages/ui/src/scroll.js - Where each history entry was left, for every neon1 product (site, 1NEON, admin, bright).
// Back, Forward, a reload, and a tab brought back from memory put the page at that spot. No framework.
//
// Each entry has an id in history.state, and its spot is kept under that id in sessionStorage, so the same page twice in
// history keeps two spots, a reload keeps them all, and they end with the tab. A product decides which entry is on screen
// and what it opens at; this keeps the spots and puts one back.
//
// A spot is a number of pixels by default. A page whose sections move against each other gives its own `read` and `aim`
// (the site's home page keeps a section and the distance into it).

const KEEP = 100;
// How long a page stands still, short of its spot, before the spot counts as gone (`orTop`)
const GONE_MS = 5000;

// On iPhone browsers with a floating toolbar the body scrolls in place of the window (html.body-scrolls)
const bodyScrolls = () => document.documentElement?.classList.contains("body-scrolls") === true;

export const pageScroller = {
  top: () => (bodyScrolls() ? document.body.scrollTop : window.scrollY),
  to: (top) => (bodyScrolls() ? document.body : window).scrollTo({ top, left: 0, behavior: "instant" }),
  height: () => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0),
};

// Where the body does the scrolling, restoring a spot doesn't stop WebKit jumping back to the address's #element, again
// and again for a couple of seconds after a reload. So the #element leaves the address. A window that scrolls itself
// ends those jumps on its own, and keeps its address
function dropSpotHash() {
  if (!bodyScrolls()) return;
  const id = location.hash.slice(1);
  let name = id;
  try { name = decodeURIComponent(id); } catch { /* a stray % */ }
  if (name && document.getElementById(name)) history.replaceState(history.state, "", location.pathname + location.search);
}

/** The id of the entry on screen, giving it one if it has none (`fresh`: a link or the app just made it) */
export function entryId(field = "key") {
  const state = history.state;
  if (state && typeof state === "object" && typeof state[field] === "string") return { id: state[field], fresh: false };
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  try { history.replaceState({ ...(state && typeof state === "object" ? state : {}), [field]: id }, ""); } catch { /* the spot lasts until the next move */ }
  return { id, fresh: true };
}

export function createScrollMemory({ storageKey, keep = KEEP, scroller = pageScroller, giveUpMs = 60_000, stillMs = 1000 }) {
  let spots;
  const load = () => {
    if (spots) return spots;
    try { spots = JSON.parse(sessionStorage.getItem(storageKey) ?? "{}") ?? {}; } catch { spots = {}; }
    return spots;
  };
  const flush = () => {
    const all = load(), keys = Object.keys(all);
    for (const key of keys.slice(0, Math.max(0, keys.length - keep))) delete all[key];
    try { sessionStorage.setItem(storageKey, JSON.stringify(all)); } catch { /* storage blocked: memory lasts until reload */ }
  };
  const get = (key) => load()[key];
  const set = (key, spot) => {
    const all = load();
    delete all[key]; // the newest goes last, so the oldest is the one let go
    all[key] = spot;
  };

  /** Forget every spot (sign-out) */
  const forget = () => {
    spots = {};
    try { sessionStorage.removeItem(storageKey); } catch { /* storage blocked */ }
  };

  /** Turn off the browser's own restoring, and write the spots down when the page is hidden or left. Returns the undo */
  const attach = () => {
    const before = history.scrollRestoration;
    try { history.scrollRestoration = "manual"; } catch { /* unsupported */ }
    // An iPhone may never send pagehide
    const hidden = () => { if (document.visibilityState === "hidden") flush(); };
    // A page shown again from the browser's cache holds the spots it had when it was left; pages seen since wrote newer ones
    const shown = (event) => { if (event.persisted) spots = undefined; };
    window.addEventListener("pagehide", flush);
    window.addEventListener("pageshow", shown);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      try { history.scrollRestoration = before; } catch { /* unsupported */ }
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("pageshow", shown);
      document.removeEventListener("visibilitychange", hidden);
    };
  };

  /**
   * Follow the entry on screen: note its spot as the reader scrolls, and first put the page at `target` if one is given.
   * The target is held while late data makes the page taller, until it stands still or the reader moves.
   * `current` says whether this entry is still the one on screen, `also` names a second key to note the spot under,
   * `orTop: true` opens at the top instead when the page no longer reaches the spot, and `note: true` notes the spot
   * at once. A page shown again from the browser's cache is put back on its spot: an iPhone shows it at the top, since
   * the browser's own restoring is off. Returns the stop.
   */
  const follow = (key, { target, current = () => true, also, note = false, orTop = false, read = scroller.top, aim = (spot) => spot } = {}) => {
    let restoring = false, away = false, frame = 0, timer = 0;
    const record = (event) => {
      // A list's own scrolling is not the page's; and once the address has moved on, this entry is no longer on screen
      if (event?.target && event.target !== document && event.target !== document.body) return;
      if (restoring || away || !current()) return;
      const spot = read();
      const kept = typeof spot === "number" ? Math.round(spot) : spot;
      set(key, kept);
      if (also) set(also, kept);
      clearTimeout(timer);
      timer = setTimeout(flush, 200);
    };
    const settle = () => { restoring = false; cancelAnimationFrame(frame); };

    const restore = (spot) => {
      settle();
      restoring = true;
      const began = performance.now();
      let height = 0, since = began;
      const step = (now) => {
        if (!restoring) return;
        const tall = scroller.height();
        if (tall !== height) { height = tall; since = now; }
        dropSpotHash();
        const to = aim(spot);
        scroller.to(to);
        if (Math.abs(scroller.top() - to) < 2 && now - since > stillMs) { settle(); record(); return; }
        // What was there is gone
        if (orTop && now - since > GONE_MS && Math.abs(scroller.top() - to) >= 2) { scroller.to(0); settle(); record(); return; }
        // A page that never got tall enough keeps its saved spot for next time
        if (now - began > giveUpMs) { settle(); return; }
        frame = requestAnimationFrame(step);
      };
      step(began);
    };

    if (target !== undefined) restore(target);
    else if (note) record();

    // Nothing is noted from the moment the page is left, so a jump to the top on the way out or back is not kept
    const leave = () => { away = true; };
    const shown = (event) => {
      away = false;
      const spot = get(key);
      if (event.persisted && spot !== undefined && current()) restore(spot);
    };
    // pageswap comes first: the page moves a few pixels as it is swapped out for the next one, before pagehide
    window.addEventListener("pageswap", leave);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", shown);

    // The reader's own move ends the restoring
    const own = () => { if (restoring) { settle(); record(); } };
    // Captured: the body's scroll (iPhone) doesn't bubble up to the window
    document.addEventListener("scroll", record, { passive: true, capture: true });
    const moves = ["wheel", "touchstart", "keydown", "mousedown"];
    for (const type of moves) window.addEventListener(type, own, { passive: true });
    return () => {
      document.removeEventListener("scroll", record, true);
      for (const type of moves) window.removeEventListener(type, own);
      window.removeEventListener("pageswap", leave);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", shown);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      flush();
    };
  };

  return { get, set, flush, forget, attach, follow };
}

// packages/portal/src/walkthrough/framing.ts - What is in view while a step plays: the thing being used, what gives it meaning (its
// label, the question above it, the card it sits in), and what it brings about. The player settles the page on them before the cursor
// moves, and seats the thought where it covers none of them.

/** A box on the screen */
export interface Box { left: number; top: number; right: number; bottom: number; /** How much more than plain words covering it costs */ weight?: number }
const GAP = 12;

export const join = (boxes: Box[]): Box => ({
  left: Math.min(...boxes.map((b) => b.left)), top: Math.min(...boxes.map((b) => b.top)),
  right: Math.max(...boxes.map((b) => b.right)), bottom: Math.max(...boxes.map((b) => b.bottom)),
});
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** How far to scroll so the most that fits is in view. `wants` goes from everything down to the thing itself; the first that fits is
 * settled on. Nothing moves when that already shows, and no further than needed when it doesn't */
export function settle(wants: Box[], area: Box): number {
  const room = area.bottom - area.top;
  const fit = wants.find((w) => w.bottom - w.top <= room);
  // The thing itself is taller than the room: its top shows
  if (!fit) { const w = wants.at(-1)!; return w.top >= area.top && w.top < area.top + room / 2 ? 0 : w.top - area.top; }
  if (fit.top >= area.top - 1 && fit.bottom <= area.bottom + 1) return 0;
  // A little air past the edge it came in from, when there is room for it
  const air = Math.min(64, (room - (fit.bottom - fit.top)) / 2);
  return fit.top < area.top ? fit.top - area.top - air : fit.bottom - area.bottom + air;
}

/** How much of a box is really hidden: a few pixels at its edge hide nothing */
const hidden = (a: Box, b: Box) => (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 6 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 6 ? overlap(a, b) : 0);
/** How far a thought's box starts under the pointer's tip, and ends over it: room for the arrow and the two small circles */
const UNDER = 26, OVER = 22;
/** Where a thought's box sits: always right under or right over the pointer, never away from it. Which of the two, and how far along,
 * is what covers least: first of the thing used and what it is about (`parts`), then of the page's other `words` */
export function seat(size: { w: number; h: number }, at: { x: number; y: number }, parts: Box[], area: Box, words: Box[] = []): { left: number; top: number; cost: number } {
  const { w, h } = size, fit = (left: number) => Math.max(area.left, Math.min(left, area.right - w));
  let best = { left: fit(at.x - 14), top: at.y + UNDER, cost: Infinity };
  for (const top of [at.y + UNDER, at.y - OVER - h]) for (const left of [at.x - 14, at.x - w / 2, at.x - w + 34].map(fit)) {
    const box = { left, top, right: left + w, bottom: top + h };
    const out = Math.max(0, box.bottom - area.bottom) + Math.max(0, area.top - top);
    const cost = out * 1e5 + parts.reduce((sum, b) => sum + hidden(box, b) * 100, 0) + words.reduce((sum, b) => sum + hidden(box, b) * (b.weight ?? 1), 0) + Math.abs(left - fit(at.x - 14)) + (top < at.y ? 600 : 0);
    if (cost < best.cost) best = { left, top, cost };
  }
  return best;
}

/** Would the box cover any of these, seated for this point? */
export function clashes(size: { w: number; h: number }, at: { x: number; y: number }, parts: Box[], area: Box, words: Box[]): boolean {
  const { left, top } = seat(size, at, parts, area, words), box = { left, top, right: left + size.w, bottom: top + size.h };
  return parts.some((b) => hidden(box, b) > 0);
}


// --- Reading the page ---

const boxOf = (el: Element): Box => { const { left, top, right, bottom } = el.getBoundingClientRect(); return { left, top, right, bottom }; };
/** Is there anything here for the eye? Words kept for screen readers alone are a pixel square, and may sit anywhere on the page */
export const drawn = ({ width, height }: { width: number; height: number }) => width > 1.5 && height > 1.5;
const shows = (el: Element) => drawn(el.getBoundingClientRect()) && getComputedStyle(el).visibility !== "hidden";
// Out of a pretend email's own document too
const up = (el: Element): Element | null => el.parentElement ?? (el.getRootNode() as Partial<ShadowRoot>).host ?? null;
const pinned = (el: Element | null) => { for (let e = el; e && e !== document.body; e = up(e)) if (/fixed|sticky/.test(getComputedStyle(e).position)) return e; return undefined; };
const OWN = ".live-layer, .live-bar, .live-sub, .live-cursor, .live-think, .live-prop, .live-pop, .live-pass, .live-shield, .live-ghost";

/** The part of the screen nothing of the player's or the app's own stands over: under the controls and any bar pinned below them, above
 * a phone's tab bar and its keyboard */
export function clearArea(but?: Element): Box {
  let top = (document.querySelector(".live-sub") ?? document.querySelector(".live-bar"))?.getBoundingClientRect().bottom ?? 0;
  let bottom = Math.min(innerHeight, visualViewport?.height ?? innerHeight);
  // A dialog, an open menu, or a pretend window stands over the app's bars, so for something in one only its own count
  const over = but && pinned(but), panel = over && over.getBoundingClientRect().height > 110 ? over : undefined;
  // A bar runs across the screen and shows no more than a bar's height (it may run on below the screen); a pinned panel or a dialog is content
  const bars = new Set([...document.querySelectorAll("header, nav, footer, [role=navigation], [role=tablist]")].filter((el) => !el.closest(OWN)).map(pinned));
  for (const at of bars) {
    const r = at?.getBoundingClientRect();
    if (!at || !r || !shows(at) || (panel && (at === panel || !panel.contains(at))) || (but && at.contains(but)) || r.width < innerWidth * 0.6 || Math.min(r.bottom, innerHeight) - r.top > 110) continue;
    if (r.top <= top + 6 && r.bottom > top) top = r.bottom;
    else if (r.bottom >= bottom - 6 && r.top < bottom) bottom = r.top;
  }
  return { left: 10, top: top + GAP, right: innerWidth - 10, bottom: bottom - GAP };
}

/** Is a message that goes by itself (role=status, pinned low on the screen) standing over this? */
export const passing = (el: Element) => { const b = boxOf(el); return [...document.querySelectorAll("[role=status], [role=alert], .toast")].some((m) => m !== el && !m.contains(el) && !m.closest(OWN) && getComputedStyle(m).position === "fixed" && shows(m) && overlap(boxOf(m), b) > 0); };

/** What is drawn over this at each point, if anything is. The page is inert while it plays, which hides it from this question; asked, it is put back at once */
export function above(el: Element, points: { x: number; y: number }[]): (Element | undefined)[] {
  if (el.getRootNode() instanceof ShadowRoot || el.closest(".live-prop")) return points.map(() => undefined);
  const shut = [...document.querySelectorAll("[inert]")], labels = [...((el as HTMLInputElement).labels ?? [])];
  for (const e of shut) e.removeAttribute("inert");
  const tops = points.map(({ x, y }) => document.elementsFromPoint(x, y).find((e) => !e.closest(OWN) || el.closest(OWN)));
  for (const e of shut) e.setAttribute("inert", "");
  return tops.map((top) => (top && !el.contains(top) && !top.contains(el) && !labels.some((l) => l.contains(top)) ? top : undefined));
}

/** Where a hand would press this: a little off-center, or the nearest part of it that nothing stands over. With a thought to show
 * beside it, the part of it from which the thought's box covers least: the foot of a tall card, so the box hangs under it */
export function aim(el: Element, thought?: { size: { w: number; h: number }; parts: Box[] }): { x: number; y: number; cost?: number } {
  const r = el.getBoundingClientRect(), area = clearArea(el);
  // Of something taller than the clear part of the screen, a place that shows
  const top = Math.max(r.top, area.top - GAP), bottom = Math.min(r.bottom, area.bottom + GAP), shown = bottom - top > 8 ? { top, bottom } : r;
  const high = shown.bottom - shown.top, y = (k: number) => shown.top + high * k, x = (k: number) => r.left + r.width * k;
  const first = { x: r.left + Math.min(r.width * 0.45, 24 + r.width * 0.2), y: y(0.55) };
  const edge = high > 48 ? [{ x: first.x, y: shown.bottom - 10 }, { x: first.x, y: shown.top + 12 }, { x: x(0.7), y: shown.bottom - 10 }] : [];
  const on = [first, ...edge, ...[0.7, 0.85, 0.12].flatMap((k) => [0.55, 0.8, 0.25].map((n) => ({ x: x(k), y: y(n) })))].filter((p) => p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight);
  const over = above(el, on), free = on.filter((_, i) => !over[i]);
  if (!free.length) return first;
  if (!thought) return free[0]!;
  const around = words(), cost = free.map((p, i) => seat(thought.size, p, thought.parts, area, around).cost + i * 20);
  const least = Math.min(...cost);
  return { ...free[cost.indexOf(least)]!, cost: least };
}

/** The lines of words in something, as they show */
function lines(root: Element): Box[] {
  const out: Box[] = [], line = document.createRange();
  for (const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); walk.nextNode();) {
    const text = walk.currentNode, own = text.parentElement!.getBoundingClientRect();
    if (!text.nodeValue!.trim() || own.bottom < 0 || own.top > innerHeight || own.width < 2 || !shows(text.parentElement!)) continue;
    line.selectNodeContents(text);
    for (const { left, top, right, bottom } of line.getClientRects()) out.push({ left, top, right, bottom });
  }
  return out.filter((b) => b.bottom > 0 && b.top < innerHeight);
}
/** The words on screen now, what is typed in a field, and the buttons, one of which may be pressed next: what a thought would rather not cover, the buttons most of all */
export function words(): Box[] {
  const root = document.querySelector("#root");
  return root ? [...boxes([...root.querySelectorAll("button, .btn, [role=button]")]).map((b) => ({ ...b, weight: 10 })), ...boxes([...root.querySelectorAll("input, textarea, select")]), ...lines(root)] : [];
}
/** What a thought keeps off: the thing used, whole, and the words of what goes with it. A tall card can spare the room, so its words count
 * like any others; and one wrapped around the thing used (a label with its field inside) can't be kept off as well */
const TALL = 140;
export const keepOff = ([el, ...rest]: Element[]): Box[] => (el ? [...boxes([el]).filter((b) => b.bottom - b.top <= TALL), ...rest.filter((e) => e.isConnected && !e.contains(el)).flatMap(lines)] : []);

const UNIT = "form, fieldset, li, article, section, dialog, [role=dialog], [role=group], [role=radiogroup], .card, .live-prop";
const HEAD = "h1, h2, h3, h4, legend, [data-about]";
/** What a target is about: the parts a thought must not cover, and the unit to show whole when it fits. `scene` adds an app's own headings, such as a question's text */
export function about(el: Element, scene?: string): { parts: Element[]; unit?: Element } {
  const parts = new Set<Element>([el]);
  for (const label of (el as HTMLInputElement).labels ?? []) parts.add(label);
  const unit = el.parentElement?.closest(UNIT) ?? undefined;
  // The last heading before it in the nearest unit that has one; for something pinned to the screen, only what is pinned with it
  const held = pinned(el);
  for (let u: Element | null | undefined = held ? undefined : unit; u; u = u.parentElement?.closest(UNIT)) {
    const before = [...u.querySelectorAll(scene ? `${HEAD}, ${scene}` : HEAD)].filter((h) => shows(h) && !h.contains(el) && !el.contains(h) && h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (before.length) { parts.add(before.at(-1)!); break; }
  }
  return { parts: [...parts].filter(shows), unit: held ? undefined : unit };
}
export const boxes = (els: Element[]) => els.filter((el) => el.isConnected && shows(el)).map(boxOf);

/** The scrolling part of the page a target sits in, nearest first; `page` last unless the target is pinned to the screen */
export function scrollers(el: Element, page: Element): Element[] {
  const out: Element[] = [];
  for (let e = up(el) as HTMLElement | null; e && e !== document.body && e !== page; e = up(e) as HTMLElement | null) {
    if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) out.push(e);
    // Pinned to the screen, a bar included: scrolling the page doesn't move it
    const { position } = getComputedStyle(e);
    if (position === "fixed" || (position === "sticky" && e.offsetHeight < 110)) return out;
  }
  return [...out, page];
}

/** Watches what an action brings about: call it before the action and what it returns after. Whatever appeared or changed its words is
 * the result, unless the whole page was swapped */
export function watch(): () => Element[] {
  const root = document.querySelector("#root") ?? document.body, path = location.pathname, was = root.querySelector("#main h1")?.textContent;
  const found = new Set<Element>();
  const see = (n: Node) => { const el = n instanceof Element ? n : n.parentElement; if (el) found.add(el); };
  const seer = new MutationObserver((list) => { for (const m of list) { if (m.type === "characterData") see(m.target); else m.addedNodes.forEach(see); } });
  seer.observe(root, { childList: true, characterData: true, subtree: true });
  return () => {
    seer.disconnect();
    if (location.pathname !== path || root.querySelector("#main h1")?.textContent !== was) return [];
    const kept = [...found].filter((el) => el.isConnected && shows(el) && !el.closest("svg, canvas, nav, header, footer") && !pinned(el) && el.textContent!.trim());
    return kept.filter((el) => !kept.some((other) => other !== el && other.contains(el)));
  };
}

/** What a visitor couldn't see at this moment, for an app's own check of its walkthroughs: a part of the step out of the clear part of
 * the screen, something drawn over the target, or the thought over any of it */
export function faults(el: Element, more: Element[], scene?: string): string[] {
  const out: string[] = [], area = clearArea(el), { parts } = about(el, scene), all = [el, ...more, ...parts.slice(1)];
  const name = (e: Element) => `${e.tagName.toLowerCase()} "${((e as HTMLElement).innerText || e.getAttribute("aria-label") || e.getAttribute("name") || "").trim().replace(/\s+/g, " ").slice(0, 40)}"`;
  // Something as tall as the room itself can't be held to the pixel
  const room = area.bottom - area.top - 2 * GAP, inside = (b: Box) => b.top >= area.top - 16 && b.bottom <= area.bottom + 16;
  const own = boxOf(el);
  if (own.bottom - own.top <= room && !inside(own)) out.push(`${name(el)} is out of view (${Math.round(own.top)} to ${Math.round(own.bottom)}, clear from ${Math.round(area.top)} to ${Math.round(area.bottom)})`);
  for (const set of [more, parts.slice(1)]) for (const e of set) {
    const both = join([own, boxOf(e)]);
    if (both.bottom - both.top <= room && !inside(boxOf(e))) out.push(`${name(e)}, which ${name(el)} is about, is out of view`);
  }
  // Asked only where some of it shows; what is out of view altogether is said above
  const hand = aim(el), top = Math.max(own.top, area.top) < Math.min(own.bottom, area.bottom) ? above(el, [{ x: hand.x, y: Math.max(area.top, Math.min(hand.y, area.bottom)) }])[0] : undefined;
  if (top) out.push(`${name(top)} is drawn over ${name(el)}`);
  if (el.matches("button:disabled")) out.push(`${name(el)} is switched off, so pressing it does nothing`);
  const box = document.querySelector<HTMLElement>(".live-think.on"), at = box?.style.transform.match(/-?[\d.]+/g)?.map(Number);
  if (box && at) {
    const b = { left: at[0]!, top: at[1]!, right: at[0]! + box.offsetWidth, bottom: at[1]! + box.offsetHeight };
    const tip = document.querySelector<HTMLElement>(".live-cursor")?.style.transform.match(/-?[\d.]+/g)?.map(Number);
    if (tip) {
      const off = Math.max(b.top - tip[1]!, tip[1]! - b.bottom), aside = Math.max(b.left - tip[0]!, tip[0]! - b.right);
      if (off < 0 || off > UNDER + 4 || aside > 12) out.push(`the thought "${box.querySelector(".txt")!.textContent}" sits away from the pointer (${Math.round(off)}px off, ${Math.round(aside)}px aside)`);
    }
    // Something filling the screen leaves the box nowhere else to be
    // The end of a line, or the edge of a button, can go under the box and still be read; much of it can't
    const covered = (o: Box, share = 0.4) => hidden(b, o) > (o.right - o.left) * (o.bottom - o.top) * share;
    for (const e of all) if (e.isConnected && (boxOf(e).bottom - boxOf(e).top) < (e === el ? TALL : room * 0.6) && (e === el ? covered(boxOf(e), 0.2) : !e.contains(el) && lines(e).some((o) => covered(o)))) out.push(`the thought "${box.querySelector(".txt")!.textContent}" covers ${name(e)}`);
  }
  return out;
}
export { boxOf };

// packages/portal/src/card-grid.ts - Home's card grid as data: where each card sits (column, row, width,
// height in cells), packing cards upward with no gaps (react-grid-layout's vertical compaction),
// moving one card and pushing the cards it lands on, and snapping a free size to a card's nearest preset
// (iOS widget sizes). Pure, so it's tested without a browser.

/** One card's place on the grid, in cells */
export interface Cell { id: string; x: number; y: number; w: number; h: number }
/** A preset size: its name and its cells on the wide grid (each card has its own set) */
export interface Size { key: string; w: number; h: number }

/** The grid's two widths: 12 columns when there's room, 4 on a phone */
export type Breakpoint = "wide" | "narrow";
export const COLS: Record<Breakpoint, number> = { wide: 12, narrow: 4 };

// What each preset is called on its chip and to a screen reader
export const SIZE_LABEL: Record<string, string> = { S: "Small", M: "Medium", T: "Tall", L: "Large", W: "Wide", B: "Bar" };

/** A preset as cells at this breakpoint. A phone maps the width (up to a quarter of the wide grid becomes
 * half the phone, anything wider the whole phone) and gives text more height, since it wraps more */
export function sizeAt(s: Size, bp: Breakpoint): Size {
  if (bp === "wide") return s;
  const half = s.w <= 3;
  return { key: s.key, w: half ? 2 : 4, h: Math.ceil(s.h * (half ? 1.25 : 1.4)) };
}

/** The preset a cell's size is, if any */
export const presetOf = (c: Pick<Cell, "w" | "h">, sizes: Size[]) => sizes.find((s) => s.w === c.w && s.h === c.h)?.key;

// Two different cells share any space
const overlaps = (a: Cell, b: Cell) => a.id !== b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Pack every card as high as it can go, keeping the reading order (row, then column). `fixed` stays put */
export function compact(cells: Cell[], fixed?: string): Cell[] {
  const order = [...cells].sort((a, b) => (a.id === fixed ? -1 : b.id === fixed ? 1 : a.y - b.y || a.x - b.x));
  const placed: Cell[] = [];
  for (const c of order) {
    const n = { ...c };
    if (n.id !== fixed) {
      n.y = 0;
      // Down from the top until nothing placed is in the way
      while (placed.some((p) => overlaps(n, p))) n.y++;
    }
    placed.push(n);
  }
  return cells.map((c) => placed.find((p) => p.id === c.id)!);
}

/** Put one card at a new place and size: whatever it lands on moves below it, then all packs upward */
export function move(cells: Cell[], id: string, to: Partial<Omit<Cell, "id">>, cols: number): Cell[] {
  const cur = cells.find((c) => c.id === id);
  if (!cur) return cells;
  const w = Math.max(1, Math.min(cols, to.w ?? cur.w));
  const n: Cell = { id, w, h: Math.max(1, to.h ?? cur.h), x: Math.max(0, Math.min(cols - w, to.x ?? cur.x)), y: Math.max(0, to.y ?? cur.y) };
  // The moved card wins its spot; what it lands on drops below it and everything packs around it
  const rest = cells.filter((c) => c.id !== id).map((c) => (overlaps(c, n) ? { ...c, y: n.y + n.h } : c));
  return compact([n, ...rest], id);
}

/** The preset nearest a free size, by distance in cells; ties go to the smaller */
export function snap(w: number, h: number, sizes: Size[]): Size {
  let best = sizes[0]!;
  let gap = Infinity;
  for (const s of sizes) {
    const d = (s.w - w) ** 2 + (s.h - h) ** 2;
    if (d < gap || (d === gap && s.w * s.h < best.w * best.h)) { best = s; gap = d; }
  }
  return best;
}

/** Fill a grid in reading order: each card at the first place it fits (the default layout, and new cards) */
export function flow(cards: { id: string; w: number; h: number }[], cols: number, start: Cell[] = []): Cell[] {
  const placed = [...start];
  for (const c of cards) {
    const w = Math.min(cols, c.w);
    let spot: Cell | undefined;
    for (let y = 0; !spot; y++) {
      for (let x = 0; x + w <= cols; x++) {
        const t = { id: c.id, x, y, w, h: c.h };
        if (!placed.some((p) => overlaps(t, p))) { spot = t; break; }
      }
    }
    placed.push(spot);
  }
  return placed;
}

/** A saved layout for the cards shown now: saved places kept (clamped to the grid), new cards added where
 * they first fit, all packed upward */
export function reconcile(saved: Cell[] | undefined, cards: { id: string; w: number; h: number }[], cols: number): Cell[] {
  const ids = new Set(cards.map((c) => c.id));
  const kept = (saved ?? []).filter((c) => ids.has(c.id)).map((c) => {
    const w = Math.min(cols, c.w);
    return { ...c, w, x: Math.max(0, Math.min(c.x, cols - w)) };
  });
  const fresh = cards.filter((c) => !kept.some((k) => k.id === c.id));
  return compact(flow(fresh, cols, compact(kept)));
}

/** One card given at least `px` of width, where the grid (`width` wide) can give it: it takes the columns that
 * needs, and whatever it then lands on packs below */
export function atLeast(cells: Cell[], id: string, px: number, width: number, gap: number, cols: number): Cell[] {
  const w = Math.min(cols, Math.ceil((px + gap) / ((width + gap) / cols)));
  const c = cells.find((k) => k.id === id);
  return !c || !width || c.w >= w ? cells : compact(cells.map((k) => (k === c ? { ...c, w, x: Math.min(c.x, cols - w) } : k)));
}

/** A free size while resizing: whole cells between the card's smallest and largest presets, pulled onto a
 * preset when within about a cell of one (a magnet, so presets are easy to hit). `preset` names it */
export function resizeTo(w: number, h: number, sizes: Size[], cols: number): { w: number; h: number; preset?: string } {
  // Bounded by the card's smallest and largest presets, and the grid's edge
  const lo = sizes.reduce((m, s) => ({ w: Math.min(m.w, s.w), h: Math.min(m.h, s.h) }), { w: Infinity, h: Infinity });
  const hi = sizes.reduce((m, s) => ({ w: Math.max(m.w, s.w), h: Math.max(m.h, s.h) }), { w: 0, h: 0 });
  const fw = Math.max(Math.min(lo.w, cols), Math.min(cols, hi.w, Math.round(w)));
  const fh = Math.max(lo.h, Math.min(hi.h, Math.round(h)));
  const near = sizes.find((s) => s.w <= cols && Math.abs(s.w - w) <= 0.75 && Math.abs(s.h - h) <= 1.5);
  return near ? { w: near.w, h: near.h, preset: near.key } : { w: fw, h: fh };
}

/** The preset whose layout a size shows. Width decides it (how much fits on a line): the widest preset
 * that fits; among presets that wide, the tallest that fits, else the shortest. Height alone never drops a
 * card to a smaller layout, so a card fitted to its content keeps the layout it was given */
export function viewFor(c: Pick<Cell, "w" | "h">, sizes: Size[]): string {
  const byW = [...sizes].sort((a, b) => a.w - b.w);
  const w = [...byW].reverse().find((s) => s.w <= c.w)?.w ?? byW[0]!.w;
  const same = sizes.filter((s) => s.w === w).sort((a, b) => a.h - b.h);
  return ([...same].reverse().find((s) => s.h <= c.h) ?? same[0]!).key;
}

/** Tidy up: the same cards and sizes, repacked in priority order (urgent first, then by size) with no gaps */
export function tidy(cells: Cell[], rank: (id: string) => number, cols: number): Cell[] {
  const order = [...cells].sort((a, b) => rank(a.id) - rank(b.id) || b.w * b.h - a.w * a.h);
  const out = flow(order.map((c) => ({ id: c.id, w: c.w, h: c.h })), cols);
  return compact(out);
}

/** How tall a card stands outside Arrange, in pixels. A size dragged by hand (`free`) is kept exactly and its
 * content reflows and scrolls inside. A preset is a ceiling, not a height: the card ends where its content
 * ends, and content that overruns the preset by less than `sliver` grows the card instead of leaving a
 * scrollbar for a line or two. Until the content is measured, the cell's own height stands */
export function settleHeight(cellPx: number, natural: number | undefined, free: boolean, sliver: number): number {
  if (free || !natural) return cellPx;
  return natural <= cellPx + sliver ? natural : cellPx;
}

/** Cards that start level and end within `near` pixels of each other end together, at the tallest, so a row
 * of cards reads as a row. Returns each id's height; cards further apart keep their own */
export function levelRow(row: { id: string; h: number }[], near: number): Map<string, number> {
  const out = new Map(row.map((r) => [r.id, r.h]));
  const sorted = [...row].sort((a, b) => b.h - a.h);
  // From the tallest down: each card within reach of the current top joins it; one further away starts its own group
  let top = sorted[0]?.h ?? 0;
  for (const r of sorted) {
    if (top - r.h <= near) out.set(r.id, top);
    else top = r.h;
  }
  return out;
}

/** Where each card stands outside Arrange, in pixels: one gap below the lowest card above it in its columns. Cards that
 * start level and nearly end level end together, whichever grid rows they came from. `top` and `height` say
 * where a card's own cell starts and how tall its content makes it */
export function settleCards(cells: Cell[], gap: number, near: number, top: (c: Cell) => number, height: (c: Cell) => number): Map<string, { y: number; h: number; even: boolean }> {
  const order = [...cells].sort((a, b) => a.y - b.y || a.x - b.x);
  const heights = new Map(order.map((c) => [c.id, height(c)]));
  const evened = new Set<string>();
  // Evening a row moves what is under it, so the cards are placed again until no row changes
  for (let pass = 0; ; pass++) {
    const out = new Map<string, { y: number; h: number; even: boolean }>();
    for (const c of order) {
      const above = order.filter((o) => o.y + o.h <= c.y && o.x < c.x + c.w && c.x < o.x + o.w && out.has(o.id)).map((o) => out.get(o.id)!);
      const y = above.length ? Math.max(...above.map((r) => r.y + r.h + gap)) : c.y === 0 ? 0 : top(c);
      out.set(c.id, { y, h: heights.get(c.id)!, even: evened.has(c.id) });
    }
    const uneven = pass < order.length && [...new Set([...out.values()].map((r) => Math.round(r.y)))].sort((a, b) => a - b)
      .map((y) => [...levelRow([...out].filter(([, r]) => Math.round(r.y) === y).map(([id, r]) => ({ id, h: r.h })), near)].filter(([id, h]) => h !== heights.get(id)))
      .find((row) => row.length);
    if (!uneven) return out;
    for (const [id, h] of uneven) { heights.set(id, h); evened.add(id); }
  }
}

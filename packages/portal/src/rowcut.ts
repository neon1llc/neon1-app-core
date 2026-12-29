// packages/portal/src/rowcut.ts - Where the menu has more rows than its window holds, its edge cuts a row through the middle, so it's
// plain there is more below. An edge that lands on a row's last few pixels reads as a drawing fault.

/** The row height that puts the edge through a row's middle, or undefined where every row fits. `row` is the height the rows have now, `tops`
 * where each starts, `end` where the last thing ends, and `edge` where the window does. Rows only grow, since they are already at their
 * least; those a hair too tall to fit shrink that hair instead, where `shrink` allows it */
export function rowCut(row: number, tops: number[], end: number, edge: number, shrink = true): number | undefined {
  if (!tops.length || end <= edge + 1) return undefined;
  const all = row - (end - edge) / tops.length;
  if (shrink && all >= row * 0.95) return Math.floor(all * 100) / 100;
  // What stands above row i and isn't a row (rules, margins) keeps its height, so row i's middle is at above + (i + 1/2) rows
  return tops.map((top, i) => (edge - (top - i * row)) / (i + 0.5)).filter((r) => r >= row).sort((a, b) => a - b)[0];
}

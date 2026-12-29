// packages/portal/src/ink-center.ts - Icons sit on their control's middle by what they draw, not by their 24-unit box.
// Lucide glyphs fill their viewBox unevenly (a mail-plus is heavier at the top, a play triangle at the left), so a
// geometrically centered icon looks off by half a pixel or more in a round button. Each icon in an icon-only control is
// shifted once by the difference between its viewBox center and its drawn bounds' center (getBBox, scaled to the icon's
// size). The search pill's glass is pulled to its left edge instead, so its ink starts as far in as the shortcut box ends.
// Runs on what's in the page, on what's added later, and again on an icon whose size or button changes (a larger text size).

// The icons inside icon-only controls and icon columns
const ICONS = ":is(.act, .icon-btn, .icon-act, .bell-btn, .side .ico) > svg.lucide, .tabbar svg.lucide, :is(.act, .icon-btn, .icon-act) > svg.help-mark";
const LEADING = ".search-btn > svg.lucide";
// The shift each measured icon has now
const moved = new WeakMap<SVGSVGElement, [number, number]>();
// Under a quarter pixel is noise; the shift never moves an icon more than 2px
const clamp = (v: number) => (Math.abs(v) < 0.25 ? 0 : Math.max(-2, Math.min(2, v)));

// How far one icon's drawn shape is from where it belongs; nothing for one that isn't drawn yet
function measure(svg: SVGSVGElement): [SVGSVGElement, number, number] | undefined {
  const vb = svg.viewBox.baseVal;
  const size = svg.getBoundingClientRect();
  if (!vb || !vb.width || !size.width) return;
  let box: DOMRect;
  try { box = svg.getBBox(); } catch { return; }
  if (!box.width || !box.height) return;
  const k = size.width / vb.width;
  let dx = (vb.x + vb.width / 2 - (box.x + box.width / 2)) * k;
  const at = size.left - (moved.get(svg)?.[0] ?? 0); // where it stands with no shift
  const button = svg.matches(LEADING) ? svg.parentElement! : undefined;
  const end = button?.querySelector<HTMLElement>(".kbd");
  if (button && end?.offsetParent) {
    const b = button.getBoundingClientRect(), e = end.getBoundingClientRect(), border = parseFloat(getComputedStyle(button).borderLeftWidth) || 0;
    dx = (b.right - border - e.right) - (at + (box.x - vb.x) * k - (b.left + border));
  }
  return [svg, clamp(dx), clamp((vb.y + vb.height / 2 - (box.y + box.height / 2)) * k)];
}

// Center every matching icon, at most once a frame. All are measured before any is moved, so the page is laid
// out once rather than once for each icon
let queued = false;
const stale = new Set<SVGSVGElement>();
function later() { if (!queued) { queued = true; requestAnimationFrame(run); } }
function run() {
  queued = false;
  const found = [...document.querySelectorAll<SVGSVGElement>(`${ICONS}, ${LEADING}`)].filter((svg) => !moved.has(svg) || stale.has(svg)).map(measure);
  stale.clear();
  for (const one of found) {
    if (!one) continue;
    const [svg, x, y] = one;
    if (x || y || moved.has(svg)) svg.style.translate = x || y ? `${x.toFixed(2)}px ${y.toFixed(2)}px` : "";
    if (!moved.has(svg)) watch(svg);
    moved.set(svg, [x, y]);
  }
}

// An icon is measured again when its own size changes, and the glass when its button or the shortcut box does too. The
// observer reports each one once on its own as it starts, which is the size just measured
const known = new WeakSet<Element>();
let sizes: ResizeObserver | undefined;
function watch(svg: SVGSVGElement) {
  if (typeof ResizeObserver === "undefined") return;
  sizes ??= new ResizeObserver((entries) => {
    for (const { target } of entries) {
      if (!known.has(target)) { known.add(target); continue; }
      const icon = target instanceof SVGSVGElement ? target : target.closest(".search-btn")?.querySelector<SVGSVGElement>(":scope > svg.lucide");
      if (icon) stale.add(icon);
    }
    if (stale.size) later();
  });
  sizes.observe(svg);
  if (!svg.matches(LEADING)) return;
  sizes.observe(svg.parentElement!);
  const end = svg.parentElement!.querySelector(".kbd");
  if (end) sizes.observe(end);
}

/** Start centering icons in icon-only controls, now and as the page changes */
export function startInkCenter(): void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  later();
}

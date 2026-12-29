// tools/line-check.mjs - Finds everything drawn beside words on a rendered page and says how far it stands from the words' middle.
// The rule is neon1.css, "The cut line": lowercase words are centered on half their x-height, and words with a capital may take the capitals' middle.
// Nothing is listed by name. A check that measures only the classes it knows passes a new row in silence, which is how the menu's portal marks
// (December 29, 2026) and the (i) before them came back. Here a drawing is anything small and painted (an svg, an image, a dot, a switch, a
// ::before or ::after), and it's measured when words stand next to it on its line.
// Usage, from a product's own check: `const rows = await lineCheck(page)`, then `misses(rows)`. Chromium only: it reads pseudo-elements' boxes through DevTools.
// A drawing that is a letter with a neck (bright's b) names its bowl's middle, in its own units, with data-cut="30".
// A fold with the browser's own triangle in place of the shared arrow is reported too.
// What is off on purpose carries data-off-line="why", on the drawing or on anything around it.


/** Farthest a drawing's middle may stand from the words' line, in CSS px. Chromium lays text on whole pixels, which takes up to half of it */
export const LIMIT = 0.75;


// Runs in the page: every small painted thing with words beside it, as { words, off, what, path, why }. `boxes` holds the pseudo-elements' boxes
function collect([boxes, ignore]) {
  const SMALLEST = 4, TALLEST = 48, NEAR = 28;
  const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: false }) && !el.closest("[inert], .sr, .sr-only, .visually-hidden") && !(el.offsetWidth <= 1 && getComputedStyle(el).overflow === "hidden");
  // An id made from a heading or a record says which one it is, not what kind
  const named = (e) => e.id && e.id.length < 16 && !/\d/.test(e.id);
  const path = (el) => { const out = []; for (let e = el; e && e !== document.body && out.length < 4; e = e.parentElement) { const c = [...e.classList].filter((x) => !/^(in|is-|js-)/.test(x)).slice(0, 2); out.unshift(e.tagName.toLowerCase() + (named(e) ? "#" + e.id : "") + c.map((x) => "." + x).join("")); if (named(e)) break; } return out.join(" > "); };

  // Each line of words, with its baseline from the font's own metrics
  const pen = document.createElement("canvas").getContext("2d"), fonts = new Map();
  const metrics = (s) => {
    const key = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    if (!fonts.has(key)) {
      // Measured large and scaled down: at its own size a canvas answers in whole pixels, which moved the middle of a button's words by one
      const k = parseFloat(s.fontSize) / 500; pen.font = `${s.fontStyle} ${s.fontWeight} 500px ${s.fontFamily}`;
      const x = pen.measureText("x"), h = pen.measureText("H");
      fonts.set(key, { ascent: x.fontBoundingBoxAscent * k, descent: x.fontBoundingBoxDescent * k, x: x.actualBoundingBoxAscent * k, cap: h.actualBoundingBoxAscent * k });
    }
    return fonts.get(key);
  };
  // How far the baseline is under a line's top. Chromium rounds the ascent and descent, each on its own, to the screen's pixels or to whole ones
  const drop = (height, m) => {
    for (const k of [devicePixelRatio, 1]) { const up = Math.round(m.ascent * k) / k; if (Math.abs(height - up - Math.round(m.descent * k) / k) < 0.1) return up; }
    return (height - m.ascent - m.descent) / 2 + m.ascent;
  };
  const lines = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode, el = text.parentElement;
    if (!/[a-z0-9]/i.test(text.data) || el.closest("svg, script, style, noscript, template, select, textarea") || !shown(el)) continue;
    const s = getComputedStyle(el), m = metrics(s), range = document.createRange();
    range.selectNodeContents(text);
    for (const r of range.getClientRects()) {
      if (r.width < 3 || r.height < 5) continue;
      const base = r.top + drop(r.height, m), upper = s.textTransform === "uppercase", data = s.textTransform === "lowercase" ? text.data.toLowerCase() : text.data;
      lines.push({ el, text: data.trim().replace(/\s+/g, " "), l: r.left, r: r.right, t: r.top, b: r.bottom, base, low: base - m.x / 2, high: base - m.cap / 2, mixed: upper || /[A-Z0-9]/.test(data) || (getComputedStyle(el, "::first-letter").textTransform === "uppercase" && s.display !== "inline"), size: parseFloat(s.fontSize) });
    }
  }

  // A box's visible edge: a ground of its own, or a border at its sides (a rule above or below is no edge)
  const edged = (el) => { const s = getComputedStyle(el); return s.backgroundImage !== "none" || (s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.backgroundColor !== "transparent") || (parseFloat(s.borderLeftWidth) > 0 && s.borderLeftStyle !== "none" && s.borderLeftColor !== "rgba(0, 0, 0, 0)"); };

  // Each drawing, by the ink it paints
  const things = [];
  const add = (el, what, box, own = el) => { if ((!ignore || !el.closest(ignore)) && box.b - box.t >= SMALLEST && box.b - box.t <= TALLEST && box.r - box.l >= SMALLEST && box.r - box.l <= TALLEST * 2) things.push({ el, own, what, ...box }); };
  for (const svg of document.querySelectorAll("svg")) {
    if (svg.parentElement.closest("svg") || !shown(svg)) continue;
    const at = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
    for (const shape of svg.querySelectorAll("path, circle, rect, line, polyline, polygon, ellipse, text, use")) {
      if (shape.closest("defs, clipPath, mask, symbol, pattern")) continue;
      const s = getComputedStyle(shape), stroke = s.stroke !== "none" && +s.strokeOpacity ? parseFloat(s.strokeWidth) || 0 : 0;
      if (s.display === "none" || s.visibility === "hidden" || +s.opacity < 0.05 || (!stroke && (s.fill === "none" || !+s.fillOpacity || s.fill === "rgba(0, 0, 0, 0)"))) continue;
      let q; try { q = shape.getBBox(); } catch { continue; }
      const m = shape.getScreenCTM(); if (!m || (!q.width && !q.height)) continue;
      const pad = stroke / 2, k = s.vectorEffect === "non-scaling-stroke" ? 1 / (Math.hypot(m.a, m.b) || 1) : 1;
      for (const [x, y] of [[q.x, q.y], [q.x + q.width, q.y], [q.x, q.y + q.height], [q.x + q.width, q.y + q.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f])) {
        const w = pad * k * Math.hypot(m.a, m.b); at.l = Math.min(at.l, x - w); at.r = Math.max(at.r, x + w); at.t = Math.min(at.t, y - w); at.b = Math.max(at.b, y + w);
      }
    }
    const cut = svg.dataset.cut, m = cut && svg.getScreenCTM();
    if (at.r > at.l) add(svg, "svg", { ...at, mid: m ? m.d * cut + m.f : undefined });
  }
  const paints = (s) => (s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.backgroundColor !== "transparent") || s.backgroundImage !== "none" || (parseFloat(s.borderTopWidth) && s.borderTopStyle !== "none" && s.borderTopColor !== "rgba(0, 0, 0, 0)") || (s.maskImage && s.maskImage !== "none");
  for (const el of document.querySelectorAll("img, i, b, span, em, input[type=checkbox], input[type=radio]")) {
    if (el.closest("svg") || el.textContent.trim() || el.querySelector("svg, img") || !shown(el)) continue;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (el.matches("img, input") || (paints(s) && r.width < r.height * 3)) add(el, el.matches("img, input") ? el.tagName.toLowerCase() : "dot", { l: r.left, r: r.right, t: r.top, b: r.bottom });
  }
  for (const [id, side, l, t, r, b] of boxes) {
    const el = document.querySelector(`[data-lc="${id}"]`);
    // Longer than it's tall three times over is an underline or a rule, not a mark
    // One centered past its own box's edge joins that box to the next (a path's chevron)
    if (!el || !shown(el) || r - l >= (b - t) * 3) continue;
    const own = el.getBoundingClientRect(), mid = (l + r) / 2;
    if (!((mid > own.right || mid < own.left) && edged(el))) add(el, side, { l, t, r, b });
  }

  // A drawing belongs to the nearest words on its line, inside the smallest box that holds both
  const out = [];
  for (const d of things) {
    const mid = d.mid ?? (d.t + d.b) / 2, tall = d.b - d.t;
    // A fold's arrow stands on a line of its summary's words. On a row of its own it has no words beside it, so nothing below would report it
    if (d.what === "::after" && d.own.matches(".n1-fold > summary") && !lines.some((w) => d.own.contains(w.el) && mid > w.t && mid < w.b)) {
      const said = lines.filter((w) => d.own.contains(w.el));
      if (said.length && mid > Math.max(...said.map((w) => w.b))) out.push({ words: said[0].text.slice(0, 32), off: Infinity, what: "the fold's arrow, on a row of its own,", path: path(d.el), why: d.el.closest("[data-off-line]")?.dataset.offLine });
    }
    const near = lines.filter((w) => mid > w.t - 2 && mid < w.b + 2 && tall < w.size * 2.1).map((w) => ({ ...w, gap: w.l >= d.r - 1 ? w.l - d.r : w.r <= d.l + 1 ? d.l - w.r : Infinity })).filter((w) => w.gap <= Math.max(NEAR, w.size * 1.6)).sort((a, b) => a.gap - b.gap);
    const w = near.find((w) => {
      // Inside a button with a visible edge, or a cell or card of its own, a drawing keeps to that box, not to the words outside it
      let box = d.own; while (box && !box.contains(w.el)) { if (box !== d.own && edged(box)) return false; box = box.parentElement; }
      if (!box || box === document.body) return false;
      w.row = box;
      for (let e = w.el; e !== box; e = e.parentElement) if (edged(e)) return false;
      // Something else drawn or a control's own edge between the two means they're neighbors, not a pair
      return !things.some((o) => o !== d && Math.abs((o.t + o.b) / 2 - mid) < 12 && (w.l > d.r ? o.l >= d.r && o.r <= w.l : o.l >= w.r && o.r <= d.l));
    });
    if (!w) continue;
    // Words that wrap, or a title with a line under it: the drawing may stand on the middle of all of them, a looser line than a word's
    const column = lines.filter((o) => w.row.contains(o.el) && o.l < w.r && o.r > w.l);
    const several = [column, column.filter((o) => o.el === w.el)].filter((block) => block.some((o) => Math.abs(o.base - w.base) > w.size * 0.8)).map((block) => [Math.min(...block.map((o) => o.t)), Math.max(...block.map((o) => o.b))]).map(([top, foot]) => (mid - (top + foot) / 2) / 3);
    // One capital anywhere in the row's own words lets the drawing stand on the capitals
    const said = w.row.closest("a, button, label, summary, li, p, h1, h2, h3, h4, dt, dd, td, th") ?? w.row;
    const capitals = lines.filter((o) => o.mixed && said.contains(o.el) && Math.abs(o.base - w.base) < 2).map((o) => mid - o.high);
    const off = [mid - w.low, ...capitals, ...several].sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    out.push({ words: w.text.slice(0, 32), off: +off.toFixed(2), what: d.what, path: path(d.el), why: d.el.closest("[data-off-line]")?.dataset.offLine });
  }
  // A fold that shows the browser's own triangle: every fold ends in the shared arrow (.n1-fold)
  for (const el of document.querySelectorAll("summary")) {
    const s = getComputedStyle(el);
    if (shown(el) && s.display.includes("list-item") && s.listStyleType.startsWith("disclosure") && getComputedStyle(el, "::marker").content === "normal") out.push({ words: el.textContent.trim().replace(/\s+/g, " ").slice(0, 32), off: Infinity, what: "the browser's own triangle, not the shared arrow,", path: path(el), why: el.closest("[data-off-line]")?.dataset.offLine });
  }
  return out;
}


// Runs in the page: marks every element whose ::before or ::after is painted and has no words of its own
function mark() {
  let n = 0;
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest("svg")) continue;
    for (const side of ["::before", "::after"]) {
      const s = getComputedStyle(el, side);
      if (s.content === "none" || s.content === "normal" || !/^(""|url|linear|'')/.test(s.content) || s.display === "none" || +s.opacity < 0.05 || s.visibility === "hidden") continue;
      const painted = (s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.backgroundColor !== "transparent") || s.backgroundImage !== "none" || (parseFloat(s.borderTopWidth) && s.borderTopStyle !== "none" && s.borderTopColor !== "rgba(0, 0, 0, 0)");
      if (painted) { el.dataset.lc ??= String(++n); el.dataset.lcSides = (el.dataset.lcSides ?? "") + side; }
    }
  }
  return n;
}


// A page is measured once it is finished: its fonts are in, and nothing more is being added. A stand-in font has another middle, so a font that
// failed is an error of its own and never a drawing off the line
async function settled(page) {
  const lost = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.status === "error").map((f) => f.family); });
  if (lost.length) throw new Error(`the font ${[...new Set(lost)].join(", ")} did not load, so nothing here can be measured`);
  const size = () => page.evaluate(() => `${document.querySelectorAll("body *").length} ${document.body.scrollHeight}`);
  for (let was = await size(), tries = 0; tries < 20; tries++) { await page.waitForTimeout(150); const now = await size(); if (now === was) return; was = now; }
}


/** Every drawing with words beside it on the page as it stands, with how far its middle is from the words' line. `ignore` names illustrations that
 * only happen to stand near words */
export async function lineCheck(page, { ignore = "" } = {}) {
  await settled(page);
  // A pointer left on a link nudges its arrow, so it is taken off the page first
  if (await page.evaluate(() => !!document.querySelector(":is(a, button, summary, label):hover"))) { await page.mouse.move(0, 0); await page.waitForTimeout(250); }
  const boxes = [];
  if (await page.evaluate(mark)) {
    const cdp = await page.context().newCDPSession(page);
    const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
    const asked = [];
    const visit = (node) => {
      const at = node.attributes?.indexOf("data-lc") ?? -1;
      if (at >= 0) {
        const sides = node.attributes[node.attributes.indexOf("data-lc-sides") + 1];
        for (const p of node.pseudoElements ?? []) if (sides.includes(`::${p.pseudoType}`)) asked.push(cdp.send("DOM.getBoxModel", { backendNodeId: p.backendNodeId }).then(({ model: { border: q } }) => boxes.push([node.attributes[at + 1], `::${p.pseudoType}`, Math.min(q[0], q[2], q[4], q[6]), Math.min(q[1], q[3], q[5], q[7]), Math.max(q[0], q[2], q[4], q[6]), Math.max(q[1], q[3], q[5], q[7])]), () => {}));
      }
      for (const child of node.children ?? []) visit(child);
    };
    visit(root);
    await Promise.all(asked);
    await cdp.detach();
  }
  const rows = await page.evaluate(collect, [boxes, ignore]);
  await page.evaluate(() => { for (const el of document.querySelectorAll("[data-lc]")) { delete el.dataset.lc; delete el.dataset.lcSides; } });
  return rows;
}


/** The rows that miss the line and don't say why, one for each kind of drawing in each place */
export function misses(rows, limit = LIMIT) {
  const seen = new Map();
  for (const r of rows) if (!r.why && Math.abs(r.off) > limit) { const key = `${r.path} ${r.what}`, was = seen.get(key); if (!was || Math.abs(r.off) > Math.abs(was.off)) seen.set(key, r); }
  return [...seen.values()];
}


/** Measures many screens and prints what misses, each kind once with where it was seen; the number of misses is the answer.
 * `lanes` are lists of [where, async () => page] that run side by side, each list in turn. A run that measures fewer than `least` pairs fails too:
 * a screen that didn't open has nothing off the line */
export async function lineRun(lanes, { least = 1, limit = LIMIT, ignore = "" } = {}) {
  const found = new Map(), broken = [];
  let pairs = 0, screens = 0;
  await Promise.all(lanes.map(async (lane) => {
    for (const [where, show] of lane) {
      try {
        const rows = await lineCheck(await show(), { ignore });
        pairs += rows.length; screens++;
        for (const m of misses(rows, limit)) { const key = `${m.path} ${m.what}`, was = found.get(key); found.set(key, { ...(was && Math.abs(was.off) >= Math.abs(m.off) ? was : m), at: [...(was?.at ?? []), where] }); }
      } catch (e) { broken.push(`${where}: ${e.message.split("\n")[0]}`); }
    }
  }));
  for (const m of [...found.values()].sort((a, b) => Math.abs(b.off) - Math.abs(a.off))) console.log(`${m.off === Infinity ? "wrong" : `${m.off > 0 ? "low " : "high"} ${Math.abs(m.off).toFixed(2)}px`}  ${m.what} beside "${m.words}"\n    ${m.path}\n    ${m.at.slice(0, 3).join(", ")}${m.at.length > 3 ? `, +${m.at.length - 3}` : ""}`);
  for (const b of broken) console.log(`did not open  ${b}`);
  const short = pairs < least;
  if (short) console.log(`only ${pairs} drawings beside words were found; at least ${least} were expected`);
  const bad = found.size + broken.length + (short ? 1 : 0);
  console.log(`line: ${bad ? `${bad} to fix` : "ok"} (${pairs} drawings beside words, ${screens} screens, limit ${limit}px)`);
  return bad;
}

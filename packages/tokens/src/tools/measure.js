// packages/tokens/src/tools/measure.js - Geometry rules for one open screen, run in the page; defines window.__layout.
// Boxes, gaps, columns, and tokens are held to a tenth of a pixel, which is layout rounding and nothing else. Ink inside a
// control (a label's caps, an icon's drawing) is held to half a pixel, the least a screen can move it.


(() => {
  const EXACT = 0.1;
  const INK = 0.5;
  // Text sits on whole device pixels, so on an ordinary screen a centered line can round half a pixel further
  // (layout/harness.mjs adds the rounding Linux does to a font's own height)
  let INK_Y = INK * 2;
  // Small readers of computed style and geometry, used by every rule below
  const px = (v) => parseFloat(v) || 0;
  const r2 = (n) => Math.round(n * 100) / 100;
  const css = (el, pseudo) => getComputedStyle(el, pseudo);
  const rect = (el) => el.getBoundingClientRect();
  const clear = (color) => !color || /rgba\(.*,\s*0\)$|transparent/.test(color);
  const spread = (a) => Math.max(...a) - Math.min(...a);


  /* --- What counts as seen --- */

  const visible = (el) => {
    const r = rect(el);
    if (r.width < 1 || r.height < 1) return false;
    // A table's head folded away on a phone clips its cells, which keep their own size
    if (rect(el.closest("thead") ?? el).width <= 1.5) return false;
    const s = css(el);
    // A clipped 1px box is for screen readers: read aloud, never painted
    if (r.width <= 1.5 && r.height <= 1.5 && /hidden|clip/.test(s.overflowX)) return false;
    return s.visibility !== "hidden" && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  };
  // Lifted out of the page's flow. A control laid over a slot of its own size still stands in the row, so it counts as in it
  const floats = (el) => {
    if (!/absolute|fixed/.test(css(el).position)) return false;
    const a = rect(el), b = rect(el.parentElement ?? el);
    return !(el.matches("button, a") && Math.abs(a.right - b.right) <= EXACT && Math.abs(a.top - b.top) <= EXACT && Math.abs(a.height - b.height) <= EXACT);
  };
  const filled = (el) => { const s = css(el); return px(s.borderTopWidth) + px(s.borderLeftWidth) > 0 || !clear(s.backgroundColor) || s.boxShadow !== "none"; };
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());

  // The open modal, when there is one: everything behind its backdrop is out of play
  const modal = () => [...document.querySelectorAll("dialog[open]")].filter((d) => d.matches(":modal")).pop();
  // The part of the page in play, without drawings' insides
  // Neo's panel is neon1.tech's (shared/chat.css) and is checked with the site
  const all = (selector = "*") => [...(modal() ?? document.body).querySelectorAll(selector)].filter((el) => (!el.closest("svg") || el.matches("svg")) && !el.closest(".n1chat, .n1chat-launch"));

  // A short address for a person to find it: up to four steps, stopping at an id
  const name = (el) => {
    const parts = [];
    for (let n = el, i = 0; n && n.nodeType === 1 && i < 4; n = n.parentElement, i++) {
      parts.unshift(n.tagName.toLowerCase() + (n.id ? `#${n.id}` : "") + [...n.classList].slice(0, 2).map((c) => `.${c}`).join(""));
      if (n.id) break;
    }
    return parts.join(" > ");
  };
  const label = (el) => (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40);
  const found = [];
  const note = (rule, el, detail) => {
    const r = rect(el);
    found.push({ rule, at: name(el), label: label(el), detail, box: [r.left + scrollX, r.top + scrollY, r.width, r.height].map(r2) });
  };


  /* --- Tokens --- */

  // Every step of the three scales in pixels, in this window
  function tokens() {
    const names = new Set();
    const walk = (rules) => { for (const rule of rules) { if (rule.cssRules) walk(rule.cssRules); if (rule.style) for (const p of rule.style) if (/^--(fs|sp|r|ctl)(-|$)/.test(p)) names.add(p); } };
    for (const sheet of document.styleSheets) walk(sheet.cssRules);
    const probe = document.body.appendChild(document.createElement("div"));
    probe.style.cssText = "position:absolute;visibility:hidden;transition:none";
    const out = { fs: [], sp: [0], r: [0] };
    for (const n of names) {
      probe.style.width = "";
      probe.style.width = `var(${n})`;
      const w = css(probe).width;
      if (w.endsWith("px")) out[n.startsWith("--fs") ? "fs" : /^--r(-|$)/.test(n) ? "r" : "sp"].push(px(w));
    }
    probe.remove();
    return out;
  }
  const step = (v, scale) => scale.some((t) => Math.abs(Math.abs(v) - t) <= EXACT);

  // Font sizes, paddings, gaps, margins, and radii must land on a token step, unless a known exception allows it
  function offToken(tk, allow) {
    for (const el of all()) {
      if (el.matches("svg, img, video, br") || !visible(el) || el.closest(".wm")) continue; // the wordmark's letters are sized against each other
      // The bar and the menu take each step a size larger on a desktop (--view-k)
      const s = css(el), r = rect(el), k = px(s.getPropertyValue("--view-k")) || 1;
      const check = (prop, v, scale) => {
        if (!v || step(v, scale) || step(v / k, scale) || allow.some((a) => a.props.includes(prop) && el.matches(a.selector))) return;
        note("off-token", el, `${prop} ${r2(v)}px is not a step`);
      };
      if (ownText(el)) check("font-size", px(s.fontSize), tk.fs);
      for (const side of ["top", "right", "bottom", "left"]) check(`padding-${side}`, px(s.getPropertyValue(`padding-${side}`)), tk.sp);
      if (/grid|flex/.test(s.display)) for (const prop of ["row-gap", "column-gap"]) check(prop, px(s.getPropertyValue(prop)), tk.sp);
      // A centered modal's margins come from the window
      if (!el.matches("dialog")) for (const side of ["top", "bottom"]) { const v = px(s.getPropertyValue(`margin-${side}`)); if (Math.abs(v) <= 64) check(`margin-${side}`, v, tk.sp); }
      // A radius of half the height is a pill, a shape and not a step
      const round = px(s.borderTopLeftRadius);
      if (!s.borderTopLeftRadius.includes("%") && round < Math.min(r.width, r.height) / 2 - INK) check("border-radius", round, [...tk.r, ...tk.sp]);
    }
  }


  /* --- Ink: where a control's drawing really sits --- */

  const pen = document.createElement("canvas").getContext("2d");
  // Each run of text as its cap band: caps over the baseline, descenders left out, as text-box-trim does
  function textInk(el) {
    const out = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      const host = t.parentElement, raw = t.textContent;
      if (!raw.trim() || !visible(host) || host.closest(".sr, .sr-only, svg")) continue;
      let left = -Infinity, right = Infinity;
      for (let n = host; n && el.contains(n); n = n.parentElement) if (/hidden|clip/.test(css(n).overflowX)) { const q = rect(n); left = Math.max(left, q.left); right = Math.min(right, q.right); }
      const range = document.createRange();
      range.setStart(t, raw.length - raw.trimStart().length);
      range.setEnd(t, raw.trimEnd().length);
      const rects = [...range.getClientRects()].filter((q) => Math.min(q.right, right) - Math.max(q.left, left) > 1);
      if (!rects.length) continue;
      const s = css(host);
      pen.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      const m = pen.measureText("H"), q = rects[0];
      const baseline = q.bottom - m.fontBoundingBoxDescent * (q.height / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent));
      out.push({ host, kind: "text", left: Math.max(left, Math.min(...rects.map((b) => b.left))), right: Math.min(right, Math.max(...rects.map((b) => b.right))), top: baseline - m.actualBoundingBoxAscent * (host.currentCSSZoom ?? 1), bottom: baseline, lines: new Set(rects.map((b) => Math.round(b.top))).size });
    }
    return out;
  }
  // Drawings: svg and images by what they draw, CSS-drawn marks by their box
  function iconInk(el) {
    const out = [];
    for (const g of el.querySelectorAll("svg, img, span, i, b")) {
      if (!visible(g) || g.parentElement.closest("svg")) continue;
      const arrow = g.parentElement.closest(".arr");
      if (arrow && el.contains(arrow)) continue;
      let r = rect(g);
      if (g.matches("svg")) {
        const b = g.getBBox(), m = g.getScreenCTM();
        if (!m || (!b.width && !b.height)) continue;
        const ends = [new DOMPoint(b.x, b.y), new DOMPoint(b.x + b.width, b.y + b.height)].map((p) => p.matrixTransform(m));
        r = { left: Math.min(ends[0].x, ends[1].x), right: Math.max(ends[0].x, ends[1].x), top: Math.min(ends[0].y, ends[1].y), bottom: Math.max(ends[0].y, ends[1].y) };
      } else if (!g.matches("img, .arr")) {
        const s = css(g);
        if (g.textContent.trim() || g.children.length || r.width < 4 || r.height < 4 || (s.backgroundImage === "none" && (s.maskImage || "none") === "none" && !filled(g))) continue;
      }
      out.push({ host: g, kind: g.matches(".arr") ? "arrow" : "icon", left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    return out;
  }
  // A mark drawn by ::before or ::after has no box to read, so side insets are left to the pictures
  const drawsPseudo = (el) => [el, ...el.querySelectorAll("*")].some((n) => ["::before", "::after"].some((p) => {
    const s = css(n, p);
    return s.content !== "none" && s.content !== "normal" && s.display !== "none" && (s.content.length > 2 || !clear(s.backgroundColor) || s.backgroundImage !== "none" || px(s.borderTopWidth) + px(s.borderLeftWidth) > 0 || (s.maskImage || "none") !== "none");
  }));

  const CONTROL = "button, [role=button], [role=tab], [role=menuitem], [role=option], summary, select, a[class*=btn], input[type=submit], label:has(> input.sr)";
  const BADGE = "[class*=badge], [class*=chip], [class*=pill], .tag, .health, mark, kbd";
  // "chips" names a row of them; "chip" or "chip-x" names one
  const isBadge = (el) => el.matches(BADGE) && (el.matches("mark, kbd, .health") || [...el.classList].some((c) => /(^|-)(badge|chip|pill|tag)(-|$)/.test(c)));

  // A filled control or badge centers its ink (text, icon, inner badge) vertically, and horizontally when it is centered
  function centering() {
    for (const el of all(`${CONTROL}, ${BADGE}`)) {
      if (!visible(el) || !(el.matches(CONTROL) || isBadge(el)) || !(filled(el) || el.matches("select"))) continue;
      if (el.matches("[role=switch], [aria-checked]")) continue; // a switch's knob sits at the end its state names
      const r = rect(el), s = css(el);
      if (r.height > 64 || r.width > innerWidth * 0.9) continue; // a card or row that can be pressed, not a button
      const box = { left: r.left + px(s.borderLeftWidth), right: r.right - px(s.borderRightWidth), top: r.top + px(s.borderTopWidth), bottom: r.bottom - px(s.borderBottomWidth) };
      const afloat = [...el.querySelectorAll("*")].filter(floats);
      const boxes = [...el.querySelectorAll("*")].filter((b) => visible(b) && !b.closest("svg") && !afloat.some((f) => f.contains(b)) && (isBadge(b) || (b.textContent.trim() && filled(b))));
      const mine = (p) => !afloat.some((f) => f.contains(p.host)) && !boxes.some((b) => b.contains(p.host));
      const text = textInk(el).filter(mine);
      const parts = [...text, ...iconInk(el).filter(mine), ...boxes.map((b) => { const q = rect(b); return { kind: "badge", left: q.left, right: q.right, top: q.top, bottom: q.bottom }; })];
      if (!parts.length) continue;
      const rows = parts.some((a) => parts.some((b) => a.bottom <= b.top + 1));
      const mid = (box.top + box.bottom) / 2;
      const off = (p) => (p.top + p.bottom) / 2 - mid;
      // Icon over label, or two lines: the group is centered, not each part
      if (rows || text.some((t) => t.lines > 1)) { if (!text.some((t) => t.lines > 1)) { const d = off({ top: Math.min(...parts.map((p) => p.top)), bottom: Math.max(...parts.map((p) => p.bottom)) }); if (Math.abs(d) > INK_Y + EXACT) note("center-vertical", el, `its content sits ${r2(Math.abs(d))}px ${d > 0 ? "low" : "high"}`); } }
      else for (const p of parts) if (p.kind !== "arrow" && Math.abs(off(p)) > INK_Y + EXACT) note("center-vertical", el, `its ${p.kind} sits ${r2(Math.abs(off(p)))}px ${off(p) > 0 ? "low" : "high"}`);
      const L = Math.min(...parts.map((p) => p.left)), R = Math.max(...parts.map((p) => p.right));
      // The set's icons and arrows start one to three pixels inside their drawing, and one step out stands for all of them
      // An icon opposite a badge, whose border is its edge, has nothing to share that step with
      const bare = parts.some((p) => p.kind === "icon"), boxed = parts.some((p) => p.kind === "badge");
      const slack = bare && boxed ? 2 : parts.some((p) => p.kind !== "text") ? 1.5 : 2 * INK;
      const hugged = Math.abs(box.right - box.left - px(s.paddingLeft) - px(s.paddingRight) - (R - L)) < 2;
      const spreads = /space-between/.test(s.justifyContent);
      if ((hugged || (/center/.test(s.justifyContent) && !spreads) || s.textAlign === "center") && !(spreads && parts.length < 2) && !drawsPseudo(el)) {
        const a = L - box.left, b = box.right - R;
        if (Math.abs(a - b) > slack + EXACT) note("center-horizontal", el, `${r2(a)}px on its left, ${r2(b)}px on its right`);
      }
    }
  }


  /* --- Gaps --- */

  // A badge beside text or another element on its line keeps a spacing step from it
  function badgeGaps(tk) {
    for (const el of all(BADGE)) {
      if (!isBadge(el) || !visible(el) || floats(el)) continue;
      const r = rect(el);
      for (const side of ["previousSibling", "nextSibling"]) {
        let n = el[side];
        while (n && (n.nodeType === 8 || (n.nodeType === 3 && !n.textContent.trim()))) n = n[side];
        if (!n) continue;
        let q;
        if (n.nodeType === 1) { if (!visible(n) || floats(n)) continue; q = rect(n); }
        else {
          const range = document.createRange(), raw = n.textContent;
          range.setStart(n, raw.length - raw.trimStart().length);
          range.setEnd(n, raw.trimEnd().length);
          const rects = [...range.getClientRects()];
          q = side === "previousSibling" ? rects.pop() : rects[0];
        }
        if (!q || Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) < r.height / 2) continue; // on another line
        // Inside a zoomed sheet a gap is drawn at the sheet's percent and checked as it was set
        const gap = (side === "previousSibling" ? r.left - q.right : q.left - r.right) / (el.currentCSSZoom ?? 1);
        if (gap < -2) continue;
        const host = css(el.parentElement);
        if (gap < 2) { if (!el.parentElement.matches(".joined, .wk-pill, [role=tablist], [role=group]")) note("gap-touching", el, `${r2(gap)}px from what is beside it`); }
        else if (n.nodeType === 1 && !/grid|contents/.test(host.display) && !step(gap, tk.sp) && !step(gap / (px(host.getPropertyValue("--view-k")) || 1), tk.sp) && !(/flex/.test(host.display) && gap > px(host.columnGap) + EXACT)) note("gap-off-scale", el, `${r2(gap)}px from what is beside it is not a step`);
      }
    }
  }

  // Buttons and links side by side keep their ink apart
  function neighbours() {
    for (const a of all("button, a, select")) {
      const n = a.nextElementSibling;
      if (!n || !n.matches("button, a, select") || !visible(a) || !visible(n) || floats(a) || floats(n) || a.closest("[role=tablist], [role=group], .joined, .lens-bar, .switch, .page-bar, .tabbar, .wk-pill")) continue;
      const ra = rect(a), rn = rect(n);
      if (Math.abs(ra.top + ra.bottom - rn.top - rn.bottom) > 12) continue;
      const ia = [...textInk(a), ...iconInk(a)], ib = [...textInk(n), ...iconInk(n)];
      const gap = ia.length && ib.length && !filled(a) && !filled(n) ? Math.min(...ib.map((p) => p.left)) - Math.max(...ia.map((p) => p.right)) : rn.left - ra.right;
      if (gap > -1 && gap < 3) note("gap-touching", a, `${r2(gap)}px from "${label(n)}"`);
    }
  }

  // In a stack, a grid, or a wrapped row, what is below sits exactly the set gap below
  function stacks() {
    for (const box of all()) {
      const s = css(box);
      if (!/grid|flex/.test(s.display) || !visible(box) || ownText(box)) continue; // words of its own take a line no child's box shows
      const grid = s.display.includes("grid"), column = s.flexDirection.startsWith("column");
      if (!grid && !column && s.flexWrap === "nowrap") continue;
      if (!grid && column && !/normal|start/.test(s.justifyContent)) continue;
      // A child that only groups (display: contents) leaves its own children in the line
      const flat = (n) => [...n.children].flatMap((k) => (css(k).display === "contents" ? flat(k) : [k]));
      const kids = flat(box).filter((k) => visible(k) && !k.matches("legend") && !floats(k) && !(grid && /span [2-9]/.test(css(k).gridRow)));
      // Items that share a line, by the line's top and bottom
      const lines = [];
      for (const k of kids.map((el) => ({ el, r: rect(el), s: css(el) })).sort((a, b) => a.r.top - b.r.top)) {
        const line = column && !grid ? undefined : lines.find((l) => k.r.top < l.bottom - 1);
        if (line) { line.items.push(k); line.bottom = Math.max(line.bottom, k.r.bottom); } else lines.push({ items: [k], top: k.r.top, bottom: k.r.bottom });
      }
      // Inside a zoomed sheet a box is measured as drawn, and its gap and margins are given as set
      const set = px(s.rowGap) * (box.currentCSSZoom ?? 1);
      lines.slice(1).forEach((line, i) => {
        const above = lines[i];
        const margins = (Math.max(...above.items.map((k) => px(k.s.marginBottom))) + Math.max(...line.items.map((k) => px(k.s.marginTop)))) * (box.currentCSSZoom ?? 1);
        const gap = line.top - above.bottom;
        // A sticky foot lies over what scrolls under it, and so does a sticky title once its card has been scrolled
        if (gap < 0 && (line.items.some((k) => k.s.position === "sticky") || (box.scrollTop > 0 && above.items.some((k) => k.s.position === "sticky")))) return;
        // A margin that pushes the last group to the foot is the layout's own
        if (line.items.some((k) => k.el.matches("[data-push]")) || Math.abs(gap - set - margins) <= EXACT * 2) return;
        const transformed = [...above.items, ...line.items].some((k) => css(k.el).transform !== "none");
        // A transformed label's painted bounds can add fractional pixels to a CSS gap in Safari
        if (gap - set - margins > (transformed ? 0.5 : 0) || gap < -EXACT) note("stack-gap", line.items[0].el, `${r2(gap)}px under what is above it, where the gap is ${r2(set + margins)}px`);
      });
      // A card shorter than its row leaves a hole under it. A board's columns are as long as their cards, and the board scrolls
      if (grid && ![s, css(box.parentElement)].some((c) => /auto|scroll/.test(c.overflowX))) for (const line of lines) for (const k of line.items) if (filled(k.el) && k.s.position !== "sticky" && line.items.length > 1 && line.bottom - k.r.bottom > EXACT * 2 && k.r.height > 64 && !kids.some((o) => rect(o).top >= k.r.bottom - 1 && rect(o).top < line.bottom && rect(o).left < k.r.right && rect(o).right > k.r.left)) note("grid-hole", k.el, `${r2(line.bottom - k.r.bottom)}px empty under it in its row`);
    }
  }

  // Cards and dialogs pad both sides alike, a first child does not pad again, and a modal sits centered
  function insets() {
    for (const card of all(".card, dialog")) {
      if (!visible(card)) continue;
      const s = css(card), r = rect(card);
      if (px(s.paddingLeft) && Math.abs(px(s.paddingLeft) - px(s.paddingRight)) > EXACT) note("uneven-inset", card, `${px(s.paddingLeft)}px left, ${px(s.paddingRight)}px right`);
      const first = [...card.children].find((k) => visible(k) && !floats(k));
      // A head that bleeds to the card's edges takes its margin back out
      const own = first ? px(css(first).paddingLeft) + px(css(first).marginLeft) : 0;
      if (first && !filled(first) && px(s.paddingLeft) >= 8 && own >= 8 && !first.matches("ul, ol, table, .row, [class*=rows]")) note("double-inset", first, `the card gives ${px(s.paddingLeft)}px and it adds ${r2(own)}px`);
      if (card.matches(":modal") && r.width < innerWidth - 2 && Math.abs(r.left - (innerWidth - r.right)) > 1) note("dialog-off-center", card, `${r2(r.left)}px from the left, ${r2(innerWidth - r.right)}px from the right`);
    }
  }


  /* --- Rhythm: lines, heads, and controls that sit together --- */

  // Two hairlines a few pixels apart read as one thick, broken line
  const above = (el) => { for (let n = el; n; n = n.parentElement) if (floats(n) || css(n).position === "sticky") return n; return undefined; };
  function doubledLines() {
    const lines = [];
    for (const el of all()) {
      if (!visible(el) || el.matches("button, select, input, textarea, .tag, .wk-label, [class*=chip], [class*=pill]")) continue;
      const s = css(el), r = rect(el);
      if (r.width < 80) continue;
      for (const [side, y] of [["Top", r.top], ["Bottom", r.bottom]]) if (px(s[`border${side}Width`]) && !clear(s[`border${side}Color`])) lines.push({ el, y, left: r.left, right: r.right, over: above(el) });
    }
    lines.sort((a, b) => a.y - b.y);
    // A row scrolled to the edge of its box is there by chance, not by layout
    const clipped = (l) => { for (let n = l.el.parentElement; n && n !== document.body; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll|hidden|clip/.test(css(n).overflowY)) { const q = rect(n); if (l.y > q.bottom - 6 || l.y < q.top + 6) return true; } return false; };
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length && lines[j].y - lines[i].y < 5; j++) {
      const a = lines[i], b = lines[j];
      if (clipped(a) || clipped(b) || a.over !== b.over) continue;
      // A collapsed table draws two meeting borders as one
      const table = a.el.closest("table");
      if (table && table === b.el.closest("table") && css(table).borderCollapse === "collapse") continue;
      // Two borders drawn on one line are one line
      if (b.y - a.y < 0.5) continue;
      if (a.el !== b.el && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 60) note("doubled-line", b.el, `${r2(b.y - a.y)}px from the line of ${name(a.el)}`);
    }
  }

  // Buttons and fields that share a row share a height and a center
  function rows() {
    const FIELD = "button, select, input:not([type=checkbox], [type=radio], [type=hidden], [type=file], [type=range]), a[class*=btn]";
    for (const box of all()) {
      const s = css(box);
      if (!/flex|grid/.test(s.display) || s.flexDirection.startsWith("column") || !visible(box)) continue;
      const kids = [...box.children].filter((k) => visible(k) && !floats(k));
      const set = kids.map((k) => (k.matches(FIELD) ? k : k.children.length === 1 && k.firstElementChild.matches(FIELD) && !k.textContent.replace(k.firstElementChild.textContent, "").trim() ? k.firstElementChild : undefined)).filter((k) => k && visible(k) && filled(k) && !k.matches("[role=switch]"));
      for (let i = 1; i < set.length; i++) {
        const a = rect(set[i - 1]), b = rect(set[i]);
        if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) < 8) continue;
        if (Math.abs(a.height - b.height) > EXACT) note("mixed-heights", set[i], `${r2(b.height)}px tall beside ${r2(a.height)}px "${label(set[i - 1])}"`);
        else if (Math.abs(a.top - b.top) > EXACT) note("row-off-line", set[i], `${r2(Math.abs(a.top - b.top))}px off "${label(set[i - 1])}"`);
      }
    }
  }

  // A title and the control beside it share one middle
  function heads() {
    for (const h of all(".section-h, .card-h, .card-head, .card-top, .page-head, .plan-head, h1")) {
      if (!visible(h) || !/flex|grid/.test(css(h).display)) continue;
      const words = textInk(h).filter((t) => !t.host.closest("button, a[class*=btn], select")), title = words[0];
      if (!title || title.lines > 1) continue;
      for (const b of h.querySelectorAll("button, a[class*=btn], select")) {
        if (!visible(b) || !filled(b) || floats(b)) continue;
        const r = rect(b), off = (r.top + r.bottom) / 2 - (title.top + title.bottom) / 2;
        // A title with a line over or under it is centered on as one block
        const block = (Math.min(...words.map((t) => t.top)) + Math.max(...words.map((t) => t.bottom))) / 2, kid = [...h.children].find((k) => k.contains(title.host)), k = kid && rect(kid);
        if (words.some((t) => t.top >= title.bottom) && (Math.abs((r.top + r.bottom) / 2 - block) <= 2 * INK_Y || (k && Math.abs((r.top + r.bottom - k.top - k.bottom) / 2) <= INK_Y))) continue;
        if (Math.abs(off) > INK_Y + EXACT && Math.abs(off) < r.height) note("title-action-off", b, `${r2(Math.abs(off))}px ${off > 0 ? "below" : "above"} the title's middle`);
      }
    }
  }

  // A tick, dot, icon, or face that opens a row sits on the middle of the row's first line of words
  function marks() {
    for (const row of all()) {
      const s = css(row);
      if (!/flex|grid/.test(s.display) || s.flexDirection.startsWith("column") || !visible(row)) continue;
      // A wrapper with no box of its own lends its children to the row
      const laid = (el) => [...el.children].flatMap((k) => css(k).display === "contents" ? laid(k) : [k]);
      const kids = laid(row).filter((k) => visible(k) && !floats(k));
      for (let i = 0; i + 1 < kids.length; i++) {
        const m = rect(kids[i]), next = rect(kids[i + 1]);
        if (m.width > 28 || m.height > 28 || textInk(kids[i]).length && !filled(kids[i])) continue;
        if (next.left < m.right - 1 || next.top > m.bottom || next.bottom < m.top) continue; // under it, not beside it
        // A menu open over the row is not on its line
        const over = (n) => n !== kids[i + 1] && (/absolute|fixed/.test(css(n).position) || over(n.parentElement));
        const ink = textInk(kids[i + 1]).filter((t) => !over(t.host));
        if (!ink.length) continue;
        // The first line of one piece of text, or the middle of a block the mark is centered on
        const top = Math.min(...ink.map((t) => t.top)), first = ink.find((t) => t.top === top);
        const mid = (m.top + m.bottom) / 2, line = (first.top + first.bottom) / 2, block = (next.top + next.bottom) / 2;
        const off = mid - line;
        // Anywhere from the middle of its capitals to the middle of its small letters, a tenth of the type lower, looks centered
        if ((off >= -INK_Y - EXACT && off <= INK_Y + EXACT + px(css(first.host).fontSize) / 10) || (Math.abs(mid - block) <= EXACT && next.height > css1lh(kids[i + 1]) * 1.5)) continue;
        note("mark-off-line", kids[i], `${r2(Math.abs(off))}px ${off > 0 ? "below" : "above"} the middle of "${label(kids[i + 1])}"`);
      }
    }
  }

  // Single lines of words beside each other share a baseline or a middle. A row that sets no alignment starts each at its own
  // top, so one taller neighbor, such as a link grown for a fingertip, leaves its words lower than the rest
  function words() {
    for (const row of all()) {
      const s = css(row);
      if (!/flex/.test(s.display) || s.flexDirection.startsWith("column") || !/normal|stretch/.test(s.alignItems) || !visible(row)) continue;
      const kids = [...row.children].filter((k) => visible(k) && !floats(k) && !filled(k) && css(k).alignSelf === "auto");
      const lines = kids.map((k) => textInk(k)).map((ink) => (ink.length && ink.every((t) => t.lines === 1 && Math.abs(t.bottom - ink[0].bottom) <= INK_Y) ? ink[0] : undefined));
      for (let i = 0; i + 1 < kids.length; i++) {
        const a = lines[i], b = lines[i + 1];
        if (!a || !b || rect(kids[i + 1]).top > rect(kids[i]).bottom - 1 || b.left < a.right) continue;
        const base = b.bottom - a.bottom, mid = (b.top + b.bottom - a.top - a.bottom) / 2;
        if (Math.min(Math.abs(base), Math.abs(mid)) > INK_Y + EXACT) note("words-off-line", kids[i + 1], `${r2(Math.abs(base))}px ${base > 0 ? "below" : "above"} the line of "${label(kids[i])}"`);
      }
    }
  }
  const css1lh = (el) => { const s = css(el); return px(s.lineHeight) || px(s.fontSize) * 1.2; };

  // A small drawn mark (a mask) with a fraction of a pixel in its size draws larger in one place than in another
  function wholeMarks() {
    for (const el of all()) {
      if (!visible(el)) continue;
      for (const part of ["", "::before", "::after"]) {
        const s = getComputedStyle(el, part || null), w = px(s.width), mask = s.maskImage || s.webkitMaskImage;
        if (!mask || mask === "none" || (part && s.content === "none") || !(w < 40)) continue;
        const physical = w * devicePixelRatio;
        if (Math.abs(physical - Math.round(physical)) > EXACT) note("mark-not-whole", el, `its ${part || "mark"} is ${r2(w)}px wide`);
      }
    }
  }

  // An outbound link's arrow stays on the line of its last word
  function arrowsAlone() {
    for (const el of all()) {
      if (!el.matches("a") || !visible(el) || css(el).display !== "inline") continue;
      const after = getComputedStyle(el, "::after");
      if (!el.querySelector(".out-arrow") && (after.content === "none" || (after.maskImage || after.webkitMaskImage || "none") === "none")) continue;
      const lines = [...el.getClientRects()], last = lines.at(-1);
      if (lines.length > 1 && last.width > 1 && last.width < px(css(el).fontSize) && last.top > lines.at(-2).top + 4) note("arrow-alone", el, "its arrow dropped to a line of its own");
    }
  }

  // A closed dialog or popover takes no room and shows no edge
  function closed() {
    for (const el of all("dialog:not([open])")) { const r = rect(el); if (css(el).display !== "none" && (r.width || r.height)) note("closed-drawn", el, `${r2(r.width)}x${r2(r.height)}px drawn while closed`); }
  }

  // How far a card's body starts under its head, one distance for words and one for rows, and whether the two share an edge
  function cardRhythm() {
    for (const card of all(".card")) {
      const kids = [...card.children].filter((k) => visible(k) && !floats(k));
      const [head, next] = kids;
      if (!next || !head.matches(".card-top, .card-head, .section-h, .card-h, .cal-head") || !px(css(head).borderBottomWidth)) continue;
      const pad = px(css(card).paddingBottom);
      if (!pad) continue;
      // A row list starts on the head's rule, its own padding standing for the card's; anything else starts one padding below it
      const list = next.matches(".factors, .rows, .feed, .updates, .todo, .im-list, .plan-g-list, .checklist, .leads, .pipe");
      const gap = rect(next).top - rect(head).bottom, want = list ? 0 : pad;
      if (card.scrollTop && css(head).position === "sticky") continue; // the card is scrolled under its head
      if (Math.abs(gap - want) > INK) note("card-rhythm", next, `${r2(gap)}px under its card's head, where it is ${r2(want)}px`);
      // The head's rule may run to the card's sides; its words start where the card's own do, and end there too
      const c = rect(card), h = rect(head), cs = css(card), hs = css(head);
      const left = h.left + px(hs.paddingLeft) - c.left - px(cs.borderLeftWidth) - px(cs.paddingLeft), right = c.right - px(cs.borderRightWidth) - px(cs.paddingRight) - h.right + px(hs.paddingRight);
      if (Math.abs(left) > EXACT) note("edge-off", head, `starts ${r2(Math.abs(left))}px ${left > 0 ? "right" : "left"} of its card's edge`);
      if (Math.abs(right) > EXACT) note("edge-off", head, `ends ${r2(Math.abs(right))}px ${right > 0 ? "left" : "right"} of its card's edge`);
    }
  }
  // Cards stacked in one column never touch, and the gap between them is the same all the way down
  function cardStacks() {
    // A row can keep the class without a card's edge, fill, or shadow
    const boxed = (el) => { const s = css(el); return el.matches(".card") && (px(s.borderLeftWidth) > 0 || !clear(s.backgroundColor) || s.boxShadow !== "none"); };
    for (const host of new Set(all(".card").map((c) => c.parentElement))) {
      const kids = [...host.children].filter((k) => visible(k) && !floats(k) && !css(k).float.match(/left|right/));
      const gaps = [];
      for (let i = 1; i < kids.length; i++) {
        const a = rect(kids[i - 1]), b = rect(kids[i]);
        if (!boxed(kids[i]) || !boxed(kids[i - 1]) || Math.abs(a.left - b.left) > 1 || b.top < a.bottom - 1) continue;
        gaps.push([b.top - a.bottom, kids[i]]);
      }
      for (const [g, el] of gaps) if (g < 4) note("cards-touching", el, `${r2(g)}px under the card above it`);
      const most = gaps.map(([g]) => r2(g)).sort((x, y) => gaps.filter(([g]) => r2(g) === y).length - gaps.filter(([g]) => r2(g) === x).length)[0];
      for (const [g, el] of gaps) if (g >= 4 && Math.abs(g - most) > INK) note("card-gap-uneven", el, `${r2(g)}px under the card above it, where its column keeps ${most}px`);
    }
  }


  /* --- Columns --- */

  // The same cell of every row starts at the same x; a cell that ends its row ends at the same x
  function columns() {
    const sets = [];
    for (const t of all("table, [role=table], [role=grid]")) if (visible(t)) sets.push([t, [...t.querySelectorAll("tr, [role=row]")].filter(visible).map((row) => [...row.children].filter(visible))]);
    for (const list of all("ul, ol, [role=list], div, section")) {
      if (list.closest("table, [contenteditable=true]")) continue;
      const kids = [...list.children].filter(visible);
      const like = (k) => `${k.tagName}.${[...k.classList].sort().join(".")}:${[...k.children].filter(visible).map((c) => c.tagName + c.classList[0]).join()}`;
      if (kids.length < 3 || kids.some((k) => like(k) !== like(kids[0]))) continue;
      const s = css(kids[0]);
      if (!/flex|grid/.test(s.display) || s.flexDirection.startsWith("column") || kids[0].children.length < 2 || Math.abs(rect(kids[1]).left - rect(kids[0]).left) > 1) continue;
      sets.push([list, kids.map((k) => [...k.children].filter((c) => visible(c) && !floats(c)))]);
    }
    for (const [host, found] of sets) {
      const size = found.map((r) => r.length).sort((a, b) => found.filter((r) => r.length === b).length - found.filter((r) => r.length === a).length)[0];
      const rows = found.filter((r) => r.length === size && !r.some((c) => c.colSpan > 1));
      if (!size || rows.length < 2) continue;
      for (let i = 0; i < size; i++) {
        const cells = rows.map((r) => rect(r[i])), lefts = cells.map((c) => c.left), rights = cells.map((c) => c.right);
        // Lined up on either edge is a column; on neither is a stagger
        if (spread(lefts) > EXACT && spread(rights) > EXACT && spread(cells.map((c) => c.left + c.right)) > EXACT * 2) note("column-stagger", host, `cell ${i + 1} starts over a range of ${r2(spread(lefts))}px in ${rows.length} rows`);
      }
    }
  }


  /* --- Overflow and overlap --- */

  const layered = (el) => { for (let n = el; n; n = n.parentElement) if (/fixed|sticky/.test(css(n).position)) return true; return false; };
  const clips = (n) => /hidden|clip|auto|scroll/.test(css(n).overflowX + css(n).overflowY);

  // Nothing scrolls the page sideways, sticks out of its row or card, or overlaps other text
  function overflow() {
    const wide = document.documentElement;
    if (wide.scrollWidth > wide.clientWidth) note("page-scrolls-sideways", document.body, `${wide.scrollWidth}px of content in ${wide.clientWidth}px`);
    // Sticky title cells can cover the next column even when the page itself fits
    for (const decision of all(".wk-sh-title .pl-decision")) {
      if (!visible(decision)) continue;
      const cell = rect(decision.closest("th")), label = rect(decision);
      if (label.left < cell.left - 0.5 || label.right > cell.right + 0.5) {
        note("past-its-cell", decision, `${r2(Math.max(cell.left - label.left, label.right - cell.right))}px outside the title cell`);
      }
    }
    // A part of a wrapping row may not stick out of it sideways (cards and grids pull their heads out on purpose, so they are not
    // held to this). The window-edge test above misses a part that is past its
    // column's edge but still inside the window (a switch 100% wide with a margin, 8px into the gutter)
    for (const host of all()) {
      const hs = css(host);
      if (!/flex/.test(hs.display) || hs.flexWrap === "nowrap" || /auto|scroll|hidden|clip/.test(hs.overflowX) || !visible(host)) continue;
      const h = rect(host), left = h.left + px(hs.borderLeftWidth) + px(hs.paddingLeft), right = h.right - px(hs.borderRightWidth) - px(hs.paddingRight);
      for (const c of host.children) {
        const cs = css(c);
        if (/absolute|fixed/.test(cs.position) || !visible(c) || (c.closest("[aria-hidden=true]"))) continue;
        const r = rect(c);
        if (r.right > right + 0.5 || r.left < left - 0.5) note("past-its-row", c, `${r2(Math.max(r.right - right, left - r.left))}px outside the ${name(host)} that holds it`);
      }
    }
    // Words that stand above or below the row that holds them cover the next row (Safari's engine lines a wrapped name up by its last line)
    for (const row of all("li, tr")) {
      if (!visible(row) || clips(row)) continue;
      const h = rect(row);
      for (const c of row.children) {
        const cs = css(c);
        if (/absolute|fixed|sticky/.test(cs.position) || !visible(c) || px(cs.marginTop) < 0 || px(cs.marginBottom) < 0 || !textInk(c).length) continue;
        const r = rect(c), off = Math.max(h.top - r.top, r.bottom - h.bottom);
        if (off > 1) note("past-its-row", c, `${r2(off)}px above or below the ${name(row)} that holds it`);
      }
    }
    // A row that can't wrap runs out of its card on a narrow phone, over the rail or the gutter, with the page still no wider
    for (const c of all("button, a, input, select, textarea")) {
      const card = c.parentElement?.closest(".card, dialog");
      if (!card || !visible(c) || layered(c) !== layered(card)) continue;
      let inside = c.parentElement;
      while (inside !== card && !clips(inside) && css(inside).position !== "absolute") inside = inside.parentElement;
      if (inside !== card) continue;
      const r = rect(c), h = rect(card);
      if (r.width && (r.left < h.left - 0.5 || r.right > h.right + 0.5)) note("past-its-card", c, `${r2(Math.max(h.left - r.left, r.right - h.right))}px outside the ${name(card)}`);
    }
    const runs = [];
    for (const el of all()) {
      if (!visible(el)) continue;
      const r = rect(el), s = css(el);
      let clip = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
      for (let n = el.parentElement; n && n !== wide; n = n.parentElement) if (clips(n)) { const q = rect(n); clip = { left: Math.max(clip.left, q.left), top: Math.max(clip.top, q.top), right: Math.min(clip.right, q.right), bottom: Math.min(clip.bottom, q.bottom) }; }
      if (clip.right === Infinity && r.right > wide.clientWidth + EXACT && !layered(el)) note("past-the-edge", el, `${r2(r.right - wide.clientWidth)}px past the window's edge`);
      if (!ownText(el)) continue;
      // What its own box cuts off is not on screen either
      if (clips(el)) clip = { left: Math.max(clip.left, r.left), top: Math.max(clip.top, r.top), right: Math.min(clip.right, r.right), bottom: Math.min(clip.bottom, r.bottom) };
      const rects = [];
      for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const range = document.createRange(); range.selectNodeContents(n); rects.push(...range.getClientRects()); }
      const seen = rects.map((q) => ({ left: Math.max(q.left, clip.left), top: Math.max(q.top, clip.top), right: Math.min(q.right, clip.right), bottom: Math.min(q.bottom, clip.bottom) })).filter((q) => q.right - q.left > 1 && q.bottom - q.top > 1);
      if (!seen.length) continue;
      if (!/^inline$/.test(s.display) && !floats(el)) {
        const out = Math.max(...rects.map((q) => Math.max(q.right - r.right, r.left - q.left)));
        if (out > (/^pre/.test(s.whiteSpace) ? px(s.fontSize) / 2 : 1) && (s.textOverflow !== "ellipsis" || /flex|grid/.test(s.display))) note(s.overflowX === "visible" ? "text-spills" : "text-cut", el, `${r2(out)}px outside its box`);
      }
      if (!layered(el)) runs.push({ el, rects: seen });
    }
    // Two runs of text on the same spot, both painted there
    for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) {
      const a = runs[i], b = runs[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      for (const p of a.rects) for (const q of b.rects) {
        const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        if (w > 2 && h > 3 && bothPainted(a.el, b.el, Math.max(p.left, q.left) + w / 2, Math.max(p.top, q.top) + h / 2)) note("text-overlap", a.el, `${r2(w)}x${r2(h)}px over "${label(b.el)}"`);
      }
    }
  }
  // Off-screen points have no hit stack, so the page moves there first
  function bothPainted(a, b, x, y) {
    const was = scrollY;
    if (y < 0 || y > innerHeight) scrollTo({ top: scrollY + y - innerHeight / 2, behavior: "instant" });
    y += was - scrollY;
    let onA = false, onB = false, both = false;
    for (const n of document.elementsFromPoint(x, y)) {
      onA ||= a.contains(n);
      onB ||= b.contains(n);
      if (onA && onB) { both = true; break; }
      if (!a.contains(n) && !b.contains(n) && !clear(css(n).backgroundColor)) break;
    }
    scrollTo({ top: was, behavior: "instant" });
    return both;
  }


  /* --- Touch --- */

  // A 44px box on each control: its own, or the invisible layer around it
  // A link that is all its line holds is a button to a fingertip, not a link inside a sentence
  const alone = (el) => { let p = el.parentElement; while (p && css(p).display === "inline") p = p.parentElement; return !!p && p.innerText.trim() === el.innerText.trim(); };

  function touch() {
    for (const el of all("button, a[href], select, summary, input:not([type=hidden]), textarea, [role=button], [role=tab], [role=menuitem], [role=switch]")) {
      if (!visible(el) || el.disabled || css(el).pointerEvents === "none") continue;
      if ((el.matches("a") && css(el).display === "inline" && !alone(el)) || (el.matches(".linkish") && ownText(el.parentElement))) continue; // a link inside a sentence keeps the line's height (WCAG 2.5.8)
      if (rect(el).bottom < 0) continue; // the skip link waits above the page until it has focus
      const own = el.matches("input") && el.closest("label") ? el.closest("label") : el;
      const r = rect(own);
      let w = r.width, h = r.height;
      for (const p of ["::before", "::after"]) { const s = css(own, p); if (s.content !== "none" && s.position === "absolute") { w = Math.max(w, px(s.width)); h = Math.max(h, px(s.height)); } }
      if (w < 44 - INK || h < 44 - INK) note("touch-target", el, `${r2(w)}x${r2(h)}px to press`);
    }
  }

  // An open menu ends above the phone's tab bar (or inside its dialog) and scrolls within itself, so its last row can be reached
  function menusEnd() {
    const bar = [...document.querySelectorAll(".tabbar")].find(visible);
    for (const menu of document.querySelectorAll(".wk-pop, .vm-panel, .bell-list, .row-menu-list")) {
      if (!visible(menu)) continue;
      const r = rect(menu), dialog = menu.closest("dialog"), side = menu.closest(".side");
      const end = dialog ? rect(dialog).bottom : bar && !side && rect(bar).top > r.top ? rect(bar).top : innerHeight;
      // The shortest a menu gets is a few rows, where a press low on the page leaves less room than that
      if (r.bottom > end + INK && r.height > 121 && r.top < end) note("menu-under-bar", menu, `${r2(r.bottom - end)}px of it is under what covers the foot of the screen`);
      if (menu.scrollWidth > menu.clientWidth + 1) note("menu-cut-sideways", menu, `${menu.scrollWidth - menu.clientWidth}px of it is past its side`);
    }
  }
  // A card's counts stand a step away from the title or month button they follow on the line
  function countsApart() {
    for (const counts of document.querySelectorAll(".head-counts")) {
      const before = counts.parentElement.previousElementSibling;
      if (!before || !visible(counts) || !visible(before)) continue;
      const a = rect(before), b = rect(counts);
      if (b.top < a.bottom && a.top < b.bottom && b.left - a.right < 4) note("counts-touch", counts, `${r2(b.left - a.right)}px after ${name(before)}`);
    }
  }
  // A round button in a row or a head never sits on the words around it
  // Words in a panel that slid over the page are in front of it, not under its buttons
  function actsClear() {
    for (const act of all(".act:not(.open)")) {
      const home = act.closest("li, tr, .card-head, .card, section");
      if (!home || !visible(act)) continue;
      const a = rect(act), words = document.createTreeWalker(home, NodeFilter.SHOW_TEXT);
      while (words.nextNode()) {
        const t = words.currentNode;
        if (!t.data.trim() || act.contains(t) || !visible(t.parentElement) || layered(t.parentElement) !== layered(act)) continue;
        const range = document.createRange(); range.selectNodeContents(t);
        const hit = [...range.getClientRects()].find((q) => Math.min(q.right, a.right) - Math.max(q.left, a.left) > 2 && Math.min(q.bottom, a.bottom) - Math.max(q.top, a.top) > 4);
        if (hit) { note("button-on-words", act, `covers "${t.data.trim().slice(0, 30)}"`); break; }
      }
    }
  }
  // A check box or a radio button is as wide as it is tall, whatever form or menu it sits in
  // One kept for a screen reader alone, under a chip that shows its state, has no shape to keep
  function boxesSquare() {
    for (const box of document.querySelectorAll("input:is([type=checkbox], [type=radio]):not([role=switch], .sr)")) {
      if (!visible(box) || px(css(box).opacity) === 0) continue;
      const r = rect(box);
      if (Math.abs(r.width - r.height) > INK) note("box-not-square", box, `drawn ${r2(r.width)} by ${r2(r.height)}px`);
    }
  }
  // On a phone the chat window sits inside the content area: one gap to the top bar, the tab bar, the rail, and the window's edge.
  // With the keyboard up, the window and the box being typed in stay above it
  function chatFit() {
    const chat = [...document.querySelectorAll(".n1chat")].find(visible), bar = document.querySelector(".shell .top");
    if (!chat || !bar || innerWidth > 640) return;
    const r = rect(chat), root = document.documentElement;
    if (root.classList.contains("kb-open")) {
      const end = visualViewport.offsetTop + visualViewport.height, box = [...chat.querySelectorAll("textarea, input")].find(visible);
      if (r.top < visualViewport.offsetTop - INK || r.bottom > end + INK) note("chat-under-keyboard", chat, `${r2(r.top)} to ${r2(r.bottom)}px, the keyboard starts at ${r2(end)}px`);
      if (box && (rect(box).top < r.top || rect(box).bottom > Math.min(end, r.bottom) + INK)) note("chat-under-keyboard", box, "the box is cut off");
      return;
    }
    const tabs = document.querySelector(".tabbar"), rail = document.querySelector(".shell.mini") ? (() => { const t = document.createElement("i"); t.style.cssText = "position:fixed;visibility:hidden;width:var(--rail)"; document.body.append(t); const w = t.getBoundingClientRect().width; t.remove(); return w; })() : 0; // --rail is a calc(), so it is read as a width
    const gaps = { top: r.top - rect(bar).bottom, right: innerWidth - r.right, bottom: (tabs && visible(tabs) ? rect(tabs).top : innerHeight) - r.bottom, left: r.left - rail };
    const g = Object.values(gaps);
    if (Math.min(...g) < 4 || Math.max(...g) - Math.min(...g) > INK) note("chat-gaps-uneven", chat, Object.entries(gaps).map(([k, v]) => `${k} ${r2(v)}px`).join(", "));
  }

  /* --- One look per part --- */

  // What a shared part looks like here, for the check to compare across screens
  function parts(selectors) {
    const out = {};
    for (const selector of selectors) for (const el of all(selector)) {
      if (!visible(el)) continue;
      const s = css(el);
      const look = ["fontSize", "fontWeight", "lineHeight", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopLeftRadius", "minHeight", "columnGap", "rowGap", "borderTopWidth", "color", "backgroundColor"].map((p) => `${p}:${s[p]}`).join(" ");
      ((out[selector] ??= {})[look] ??= []).push(`${name(el)} "${label(el)}"`);
    }
    return out;
  }


  window.__layout = {
    async run({ touchScreen = false, allow = [], shared = [], rounding = 0 } = {}) {
      INK_Y = INK * 2 + rounding;
      found.length = 0;
      // Before the page goes back to its top, since an open menu ends where the screen did when it opened
      menusEnd();
      for (const n of [window, document.body]) n.scrollTo({ top: 0, behavior: "instant" });
      // The chat window follows the top bar through a value the page updates on its next frame, so the first frame at the top is waited for
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const tk = tokens();
      offToken(tk, allow);
      centering();
      badgeGaps(tk);
      neighbours();
      stacks();
      insets();
      doubledLines();
      rows();
      heads();
      marks();
      words();
      columns();
      overflow();
      if (touchScreen) touch();
      closed();
      wholeMarks();
      arrowsAlone();
      cardRhythm();
      cardStacks();
      boxesSquare();
      countsApart();
      actsClear();
      chatFit();
      return { findings: found.slice(), parts: parts(shared), tokens: tk };
    },
  };
})();

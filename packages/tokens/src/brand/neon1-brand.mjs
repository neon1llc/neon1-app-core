#!/usr/bin/env node
// brand/neon1-brand.mjs - Draws every neon1 logo, icon, and favicon from brand.json and the site's own bar.
// Usage (from brand/, after npm ci):
//   node neon1-brand.mjs set <dir>        the full logo set (see README.md); never overwrites a file
//   node neon1-brand.mjs site [SITE_DIR]  the site's favicons, square logo, and lockups (make icons)
//   node neon1-brand.mjs one --art logo-horizontal --look sentinel --color sentinelgreen [--bg transparent]
//        [--layout trim] [--format svg|png|jpg|pdf] [--size 1024] --out FILE
//   node neon1-brand.mjs check            compares the drawn lockups with the live bar, pixel for pixel
//
// The wordmark is the site's: the bar is laid out by Chromium from the site's own CSS and fonts, each letter's
// place is read from that layout, and the letters are drawn as outlines from the same font files. So a logo
// file is the bar, with no font needed to show it. Marks are stroked shapes in a 64-unit box (brand.json).
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import * as fontkit from "fontkit";
import wawoff2 from "wawoff2";
import { chromium } from "playwright";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..");
const SPEC = JSON.parse(readFileSync(join(HERE, "brand.json"), "utf8"));
const LOOKS = Object.keys(SPEC.looks);
const r4 = (n) => +n.toFixed(4);

// ---------- Color ----------
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// ---------- Marks ----------
function partsOf(m, which) {
  return m[which].parts.map((p) => (p.ref ? { ...m[p.ref.split(".")[0]].parts[+p.ref.split(".")[1]], w: p.w } : p));
}
// draw(color, extra): the mark's shapes in its 64-unit box; color may be an array (one per ring); extra widens every stroke (outlines)
function markDraw(m, which) {
  const parts = partsOf(m, which);
  return (color, extra = 0) => parts.map((p) => {
    const w = r4(p.w + extra);
    if (p.r) return p.r.map((r, i) => `<circle cx="32" cy="32" r="${r}" fill="none" stroke="${Array.isArray(color) ? color[i] : color}" stroke-width="${w}"/>`).join("");
    return `<path d="${p.d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join("");
}

// ---------- The site's bar, measured ----------
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".json": "application/json", ".ico": "image/x-icon" };
function serve(root) {
  const server = createServer((req, res) => {
    let p = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "index.html");
    if (!existsSync(p)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" });
    res.end(readFileSync(p));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

async function openBar(page, url, look) {
  const { style, theme } = SPEC.looks[look];
  await page.goto(url, { waitUntil: "load" });
  await page.evaluate(({ style, theme }) => {
    const h = document.documentElement;
    h.dataset.siteStyle = style; h.dataset.style = style; h.dataset.siteTheme = theme;
  }, { style, theme });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

// Where the bar puts the mark and each letter, relative to the mark's top-left, in CSS px
async function measure(page) {
  return page.evaluate(() => {
    const a = document.querySelector(".n1-bar .n1-logo"), svg = a.querySelector("svg"), sr = svg.getBoundingClientRect();
    const runs = [];
    for (const span of a.querySelectorAll(".ne, .one")) {
      const cs = getComputedStyle(span), t = span.firstChild, chars = [];
      const probe = document.createElement("span");
      probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
      span.appendChild(probe);
      const baseline = probe.getBoundingClientRect().bottom - sr.top;
      probe.remove();
      for (let i = 0; i < t.length; i++) {
        const rg = document.createRange(); rg.setStart(t, i); rg.setEnd(t, i + 1);
        chars.push({ ch: t.data[i], x: rg.getBoundingClientRect().left - sr.left });
      }
      runs.push({ family: cs.fontFamily.split(",")[0].replace(/["']/g, "").trim(), size: parseFloat(cs.fontSize), weight: +cs.fontWeight, baseline, chars });
    }
    return { mark: { w: sr.width, h: sr.height }, runs, color: getComputedStyle(a).color };
  });
}

const fontCache = new Map();
async function font(family, weight) {
  const file = SPEC.fonts[family];
  if (!file) throw new Error(`no font file for ${family} in brand.json`);
  if (!fontCache.has(family)) fontCache.set(family, fontkit.create(Buffer.from(await wawoff2.decompress(readFileSync(join(REPO, file))))));
  return fontCache.get(family).getVariation({ wght: weight });
}

// The wordmark's letters as outlines, in the bar's px, with their ink box
async function letters(bar) {
  let d = "", ink = [Infinity, Infinity, -Infinity, -Infinity];
  for (const run of bar.runs) {
    const f = await font(run.family, run.weight), k = run.size / f.unitsPerEm;
    for (const c of run.chars) {
      const g = f.glyphForCodePoint(c.ch.codePointAt(0));
      const p = g.path.scale(k, -k).translate(c.x, run.baseline);
      d += p.toSVG();
      const b = p.bbox;
      ink = [Math.min(ink[0], b.minX), Math.min(ink[1], b.minY), Math.max(ink[2], b.maxX), Math.max(ink[3], b.maxY)];
    }
  }
  return { d: d.replace(/(\d+\.\d{3})\d+/g, "$1"), ink };
}

// ---------- Artwork: { title, ink, draw(color, extra), unit } in one coordinate space; unit = mark units per space unit ----------
async function artworks(browser, url) {
  // Measured at 4x, as a retina screen lays text out; at 1x Chromium rounds each letter to a whole pixel
  const page = await browser.newPage({ deviceScaleFactor: 4, viewport: { width: 1200, height: 400 } });
  const N = SPEC.marks.neon1, art = {};
  for (const [key, m] of Object.entries(SPEC.marks)) art[`icon-${key}`] = { key, m, title: `${m.name} icon`, ink: m.full.ink, draw: markDraw(m, "full"), unit: 1 };
  for (const look of LOOKS) {
    await openBar(page, url, look);
    const bar = await measure(page), w = await letters(bar), s = bar.mark.w / 64, mark = markDraw(N, "full");
    const text = (color, extra) => `<path d="${w.d}" fill="${color}"${extra ? ` stroke="${color}" stroke-width="${r4(extra * s)}" stroke-linejoin="round"` : ""}/>`;
    const markInk = N.full.ink.map((v) => v * s);
    art[`wordmark-${look}`] = { title: `neon1 wordmark, ${look}`, ink: w.ink, draw: (c, e = 0) => text(c, e), unit: s, bar };
    art[`logo-horizontal-${look}`] = {
      title: `neon1 logo, horizontal, ${look}`, unit: s, bar,
      ink: [Math.min(markInk[0], w.ink[0]), Math.min(markInk[1], w.ink[1]), Math.max(markInk[2], w.ink[2]), Math.max(markInk[3], w.ink[3])],
      draw: (c, e = 0) => `<g transform="scale(${r4(s)})">${mark(c, e)}</g>${text(c, e)}`,
    };
    // Stacked: the v5 arrangement, mark centered above the wordmark at 51% of its width, the gap 41% of its height
    const ww = w.ink[2] - w.ink[0], wh = w.ink[3] - w.ink[1], mi = N.full.ink;
    const ks = (SPEC.stacked.markShareOfWordmark * ww) / (mi[2] - mi[0]);
    const mh = (mi[3] - mi[1]) * ks, top = w.ink[1] - SPEC.stacked.gapShareOfWordmarkHeight * wh - mh;
    const tx = w.ink[0] + (ww - (mi[2] - mi[0]) * ks) / 2 - mi[0] * ks, ty = top - mi[1] * ks;
    art[`logo-stacked-${look}`] = {
      title: `neon1 logo, stacked, ${look}`, unit: s, bar,
      ink: [w.ink[0], top, w.ink[2], w.ink[3]],
      // The mark's strokes scale with it; its outline matches the letters' in the space's own units
      draw: (c, e = 0) => `<g transform="translate(${r4(tx)} ${r4(ty)}) scale(${r4(ks)})">${mark(c, (e * s) / ks)}</g>${text(c, e)}`,
    };
  }
  await page.close();
  return art;
}

// ---------- Placing artwork on a canvas ----------
// Square layouts: the ink's longer side takes `share` of the canvas. trim: the ink plus a thin margin, longer side = size
function place(ink, layout, size) {
  const [x0, y0, x1, y1] = ink, w = x1 - x0, h = y1 - y0, share = SPEC.layouts[layout];
  if (share) {
    const k = (share * size) / Math.max(w, h);
    return { W: size, H: size, k, tx: (size - w * k) / 2 - x0 * k, ty: (size - h * k) / 2 - y0 * k, margin: Math.min((size - w * k) / 2, (size - h * k) / 2) };
  }
  const m = SPEC.trimMargin * Math.min(w, h), k = size / Math.max(w + 2 * m, h + 2 * m);
  const W = Math.round((w + 2 * m) * k), H = Math.round((h + 2 * m) * k);
  return { W, H, k, tx: (W - w * k) / 2 - x0 * k, ty: (H - h * k) / 2 - y0 * k, margin: m * k };
}

function glowFilter(margin, unit) {
  const k = Math.min(margin / 51, 4);
  return `<defs><filter id="glow" filterUnits="userSpaceOnUse" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">` +
    SPEC.glow.halos.map(([sd, c, o], i) => `<feGaussianBlur in="SourceAlpha" stdDeviation="${r4(sd * k)}" result="b${i}"/><feFlood flood-color="${c}" flood-opacity="${o}"/><feComposite in2="b${i}" operator="in" result="c${i}"/>`).join("") +
    `<feMerge>${SPEC.glow.halos.map((_, i) => `<feMergeNode in="c${i}"/>`).join("")}<feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
}

// One finished SVG. look: { color | colors, bg, outline: hex, glow }
function svgOf(a, layout, size, look) {
  const p = place(a.ink, layout, size), C = SPEC.colors;
  const bg = SPEC.backgrounds[look.bg];
  const inner = (body) => `<g transform="translate(${r4(p.tx)} ${r4(p.ty)}) scale(${r4(p.k)})">${body}</g>`;
  const ext = a.m?.outline ?? SPEC.marks.neon1.outline;
  let body;
  if (look.layers) body = inner(a.draw(look.layers));
  else if (look.glow) body = `<g filter="url(#glow)">${inner(a.draw(SPEC.glow.sign))}</g>`;
  else if (look.outline) body = inner(a.draw(look.outline, 2 * ext) + a.draw(C[look.color]));
  else body = inner(a.draw(look.hex || C[look.color]));
  const title = `${a.title}, ${look.tag} on ${look.bg}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${p.W} ${p.H}" width="${p.W}" height="${p.H}"><title>${title}</title>` +
    (look.glow ? glowFilter(p.margin) : "") + (bg ? `<rect width="${p.W}" height="${p.H}" fill="${bg}"/>` : "") + body + `</svg>`;
}

// Every color, ground, and treatment an artwork comes in. Plain colors skip grounds they fall under minContrast on
function looksFor(a) {
  const C = SPEC.colors, out = [];
  for (const [cn, hex] of Object.entries(C)) {
    for (const [bn, bhex] of Object.entries(SPEC.backgrounds))
      if (!bhex ? true : contrast(hex, bhex) >= SPEC.minContrast) out.push({ tag: cn, color: cn, bg: bn });
    if (cn === "black" || cn === "white") continue;
    const outs = { ...SPEC.outlineColors };
    if (SPEC.crossOutline[cn]) outs[SPEC.crossOutline[cn]] = C[SPEC.crossOutline[cn]];
    for (const [on, ohex] of Object.entries(outs)) out.push({ tag: `${cn}-outline${on}`, color: cn, outline: ohex, bg: "transparent" });
  }
  for (const bg of ["transparent", "black", "offblack"]) out.push({ tag: `${SPEC.glow.color}-glow`, glow: true, bg });
  for (const [tag, l] of Object.entries(a.m?.layers || {})) for (const bg of l.on) out.push({ tag, layers: l.c, bg });
  return out;
}

// ---------- Rendering ----------
async function renderer(browser) {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const sized = (svg, W, H) => svg.replace(/(<svg[^>]*?) width="[\d.]+" height="[\d.]+"/, `$1 width="${W}" height="${H}"`);
  const dims = (svg) => svg.match(/<svg[^>]*? width="([\d.]+)" height="([\d.]+)"/).slice(1).map(Number);
  const fit = (svg, size) => { const [w, h] = dims(svg), k = size / Math.max(w, h); return [Math.round(w * k), Math.round(h * k)]; };
  return {
    async png(svg, size, type = "png") {
      const [W, H] = fit(svg, size);
      await page.setViewportSize({ width: W, height: H });
      await page.setContent(`<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${sized(svg, W, H)}`);
      return page.screenshot({ type, ...(type === "jpeg" ? { quality: 95 } : { omitBackground: true }), clip: { x: 0, y: 0, width: W, height: H } });
    },
    // A vector PDF one page the size of the art, its longer side `inches` long
    async pdf(svg, inches = 4) {
      const [W, H] = fit(svg, inches * 96);
      await page.setContent(`<!doctype html><style>@page{size:${W}px ${H}px;margin:0}html,body{margin:0}svg{display:block}</style>${sized(svg, W, H)}`);
      return page.pdf({ width: `${W}px`, height: `${H}px`, printBackground: true, pageRanges: "1" });
    },
    page,
  };
}

// An ICO whose entries are PNGs (every current browser reads them), largest last
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(([size, data], i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size % 256, e); head.writeUInt8(size % 256, e + 1);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...pngs.map(([, d]) => d)]);
}

// Square icons for apps and tabs, from the mark's small drawing (tabs) or full one
function appSvg(m, ground, color, share, size, small) {
  const which = small ? "small" : "full", a = { ink: m[which].ink, draw: markDraw(m, which), unit: 1, title: `${m.name} icon` };
  const p = place(a.ink, "tight", size), k = (share * size) / Math.max(a.ink[2] - a.ink[0], a.ink[3] - a.ink[1]);
  const tx = (size - (a.ink[2] - a.ink[0]) * k) / 2 - a.ink[0] * k, ty = (size - (a.ink[3] - a.ink[1]) * k) / 2 - a.ink[1] * k;
  void p;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">` +
    (ground ? `<rect width="${size}" height="${size}" fill="${ground}"/>` : "") +
    `<g transform="translate(${r4(tx)} ${r4(ty)}) scale(${r4(k)})">${a.draw(color)}</g></svg>`;
}
// Transparent favicon SVG with a square viewBox around the small drawing
function favSvg(m, color, style = "") {
  const [x0, y0, x1, y1] = m.small.ink, s = Math.max(x1 - x0, y1 - y0) + 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r4((x0 + x1 - s) / 2)} ${r4((y0 + y1 - s) / 2)} ${r4(s)} ${r4(s)}">${style}${markDraw(m, "small")(color)}</svg>\n`;
}

async function favicons(r, m, put) {
  const C = SPEC.colors, A = SPEC.app, light = C[A.lightColor], dark = C[A.darkColor];
  put("favicon.svg", favSvg(m, light, `<style>@media (prefers-color-scheme:dark){path,circle{stroke:${dark}}}</style>`));
  put("favicon-awake.svg", favSvg(m, light));
  put("favicon-matrix.svg", favSvg(m, dark));
  put("mask-icon.svg", favSvg(m, "#000000"));
  for (const [suffix, ground, color] of [["", A.dark, dark], ["-light", A.light, light]]) {
    const small = [];
    for (const s of [16, 32, 48]) { const png = await r.png(appSvg(m, ground, color, 0.8, s, true), s); small.push([s, png]); put(`favicon-${s}${suffix}.png`, png); }
    put(`favicon${suffix}.ico`, ico(small));
    // 0.52 keeps maskable art inside the 80% safe circle
    for (const [name, size, share] of [["apple-touch-icon", 180, 0.66], ["icon-192", 192, 0.66], ["icon-512", 512, 0.66], ["icon-1024", 1024, 0.66], ["icon-maskable-192", 192, 0.52], ["icon-maskable-512", 512, 0.52]])
      put(`${name}${suffix}.png`, await r.png(appSvg(m, ground, color, share, size, false), size));
  }
  // Tabs: no ground; link only the 48 px PNGs (media="(prefers-color-scheme: ...)") and favicon.svg
  const tab = [];
  for (const s of [16, 32, 48]) {
    const l = await r.png(appSvg(m, null, light, 0.94, s, true), s); tab.push([s, l]);
    put(`tab-${s}-light.png`, l);
    put(`tab-${s}-dark.png`, await r.png(appSvg(m, null, dark, 0.94, s, true), s));
  }
  put("tab.ico", ico(tab));
}

// ---------- Commands ----------
const FOLDERS = (key) => {
  if (key.startsWith("icon-")) return SPEC.marks[key.slice(5)].dir;
  const [kind, ...rest] = key.split("-");
  return kind === "wordmark" ? `neon1-wordmark/${rest.join("-")}` : `neon1-logo/${rest.join("-")}`;
};
const STEM = (key) => key.startsWith("icon-") ? SPEC.marks[key.slice(5)].dir : `neon1-${key}`;

async function cmdSet(out) {
  out = resolve(out);
  const { server, url } = await serve(join(REPO, "src/app/public"));
  const browser = await chromium.launch(), r = await renderer(browser);
  const art = await artworks(browser, url);
  server.close();
  const put = (f, data) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, data, { flag: "wx" }); };
  let files = 0;
  const sheet = [];
  for (const [key, a] of Object.entries(art)) {
    const dir = join(out, FOLDERS(key)), stem = STEM(key);
    let n = 0;
    for (const layout of Object.keys(SPEC.layouts)) for (const look of looksFor(a)) {
      const name = `${stem}_${layout}_${look.tag}_on-${look.bg}`, svg = svgOf(a, layout, 2048, look), opaque = !!SPEC.backgrounds[look.bg];
      put(join(dir, "svg", `${name}.svg`), svg);
      for (const s of [2048, 1024, 512]) put(join(dir, `png-${s}`, `${name}.png`), await r.png(svg, s));
      if (opaque) put(join(dir, "jpg-1024", `${name}.jpg`), await r.png(svg, 1024, "jpeg"));
      else put(join(dir, "pdf", `${name}.pdf`), await r.pdf(svg));
      files += opaque ? 5 : 5; n++;
      if (layout === (key.startsWith("icon-") ? "padded" : "trim")) sheet.push({ key, label: `${look.tag} on ${look.bg}`, file: join(dir, "png-512", `${name}.png`), dark: !opaque && (/matrixgreen|sentinelleaf|white|glow|dark/.test(look.tag)) });
    }
    if (key.startsWith("icon-")) await favicons(r, a.m, (f, d) => { put(join(dir, "favicon", f), d); files++; });
    console.log(`${FOLDERS(key)}: ${n} variants`);
  }
  // Contact sheet: one layout of each artwork, every color and ground
  const uri = (f) => "data:image/png;base64," + readFileSync(f).toString("base64");
  let html = `<!doctype html><style>body{margin:0;padding:24px;width:1400px;background:#8a8f8a;font:11px system-ui}h2{margin:16px 0 8px;font-size:16px}section{display:flex;flex-wrap:wrap;gap:10px}figure{margin:0;width:160px}figure div{height:110px;display:grid;place-items:center}img{max-width:160px;max-height:110px}figcaption{margin-top:3px;word-break:break-word}</style>`;
  for (const key of Object.keys(art)) {
    html += `<h2>${art[key].title} · ${FOLDERS(key)}/</h2><section>`;
    for (const t of sheet.filter((s) => s.key === key)) html += `<figure><div style="background:${t.dark ? "#333" : "#ddd"}"><img src="${uri(t.file)}"></div><figcaption>${t.label}</figcaption></figure>`;
    html += "</section>";
  }
  await r.page.setViewportSize({ width: 1448, height: 800 });
  await r.page.setContent(html);
  put(join(out, "contact-sheet.png"), await r.page.screenshot({ fullPage: true }));
  await browser.close();
  console.log(`${files} files in ${out}`);
}

// The site's own copies: tab and touch icons, the square logo for search and structured data, and the lockups PDFs and pages use.
// Media never changes in place, so a redrawn file takes a new name here and wherever it is linked (then make rehash)
const SITE_FILES = {
  lockups: [
    ["media/neon1-logo-v6-horizontal.svg", "logo-horizontal-sentinel", "sentinelgreen"],
    ["media/neon1-logo-v6-stacked.svg", "logo-stacked-sentinel", "sentinelgreen"],
  ],
  squareLogo: "media/neon1-logo-v6-512.png",
  mailGreen: "#28A558",
};
async function cmdSite(siteDir) {
  const SITE = resolve(siteDir || join(REPO, "src/app/public"));
  const { server, url } = await serve(SITE);
  const browser = await chromium.launch(), r = await renderer(browser);
  const art = await artworks(browser, url);
  server.close();
  const N = SPEC.marks.neon1, C = SPEC.colors, A = SPEC.app, full = markDraw(N, "full"), small = markDraw(N, "small");
  const put = (f, d) => { const p = resolve(SITE, f); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, d); console.log("site:", f); };
  // The framing the site's icons have always had (scripts/icons.cjs before v6): tabs fill viewBox 1 2 62 62 with no ground;
  // touch icons and the square logo sit on the dark ground with 12 units around the mark, tab sizes with 5
  const sq = (size, isSmall, color, ground) => {
    if (!ground && isSmall) return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="1 2 62 62">${small(color)}</svg>`;
    const pad = isSmall ? 5 : 12, box = 64 + 2 * pad;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-pad} ${-pad + 1} ${box} ${box}">` +
      (ground ? `<rect x="${-pad}" y="${-pad + 1}" width="${box}" height="${box}" fill="${ground}"/>` : "") + (isSmall ? small : full)(color) + "</svg>";
  };
  const shot = (svg, size) => r.png(svg, size);
  const tabs = [];
  for (const s of [16, 32, 48]) tabs.push([s, await shot(sq(s, true, C[A.lightColor]), s)]);
  // index.html picks favicon-tab-light or -dark by the browser's mode; favicon.ico can't, so it carries brand green
  put("favicon.ico", ico(tabs));
  put("favicon-48.png", tabs[2][1]);
  put("favicon-tab-light.png", tabs[2][1]);
  put("favicon-tab-dark.png", await shot(sq(48, true, C[A.darkColor]), 48));
  put("apple-touch-icon.png", await shot(sq(180, false, C[A.darkColor], A.dark), 180));
  // Kept at its fixed URL for crawlers that ask for it; index.html doesn't link it, since Chrome then used it for tabs
  put("favicon-192.png", await shot(sq(192, false, C[A.lightColor]), 192));
  put(SITE_FILES.squareLogo, await shot(sq(512, false, C[A.darkColor], A.dark), 512));
  // Outlook for Windows can't draw 1NEON's bordered-box mail logo, so it gets this image, in a mid green that reads on white and dark cards
  put("shared/mail/neon1-mark-v6-mid.png", await shot(appSvg(N, null, SITE_FILES.mailGreen, 0.96, 96, false), 96));
  for (const [file, key, color] of SITE_FILES.lockups) put(file, svgOf(art[key], "trim", 512, { tag: color, color, bg: "transparent" }) + "\n");
  await browser.close();
}

async function cmdOne(args) {
  const o = Object.fromEntries(args.reduce((acc, v, i, a) => (v.startsWith("--") ? [...acc, [v.slice(2), a[i + 1]]] : acc), []));
  // icon (neon1), icon-1NEON, icon-admin, icon-dev; wordmark, logo-horizontal, logo-stacked take --look
  const fullKey = o.art === "icon" ? "icon-neon1" : o.art.startsWith("icon-") ? o.art : `${o.art}-${o.look || "sentinel"}`;
  const { server, url } = await serve(join(REPO, "src/app/public"));
  const browser = await chromium.launch(), r = await renderer(browser);
  const art = await artworks(browser, url);
  server.close();
  const a = art[fullKey];
  if (!a) throw new Error(`unknown art ${fullKey}; one of ${Object.keys(art).join(", ")}`);
  const color = o.color || "sentinelgreen", bg = o.bg || "transparent", layout = o.layout || "trim", size = +(o.size || 1024);
  const look = o.outline ? { tag: color, color, bg, outline: SPEC.colors[o.outline] || o.outline } : o.glow ? { tag: "glow", glow: true, bg } : { tag: color, color, bg, hex: color.startsWith("#") ? color : undefined };
  const svg = svgOf(a, layout, size, look), fmt = o.format || extname(o.out).slice(1);
  const data = fmt === "svg" ? svg : fmt === "pdf" ? await r.pdf(svg) : await r.png(svg, size, fmt === "jpg" ? "jpeg" : "png");
  mkdirSync(dirname(resolve(o.out)), { recursive: true });
  writeFileSync(o.out, data);
  await browser.close();
  console.log(o.out);
}

// The drawn horizontal lockup against the bar itself, both at 4x, compared pixel by pixel. The bar's text is drawn with
// grayscale smoothing for the comparison: macOS otherwise thickens text a little as it rasterizes, which no outline carries
async function cmdCheck() {
  const { server, url } = await serve(join(REPO, "src/app/public"));
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 4, viewport: { width: 900, height: 200 } });
  const art = await artworks(browser, url);
  let worst = 0;
  for (const look of LOOKS) {
    await openBar(page, url, look);
    const box = await page.evaluate(() => {
      const a = document.querySelector(".n1-bar .n1-logo"), s = a.querySelector("svg").getBoundingClientRect();
      a.style.cssText += ";text-shadow:none;background:transparent;box-shadow:none"; a.querySelector("svg").style.filter = "none";
      document.querySelectorAll("canvas, .veil, #rain, #lens").forEach((e) => (e.style.visibility = "hidden"));
      const st = document.createElement("style"); st.textContent = "*,*::before,*::after{background:#fff !important;backdrop-filter:none !important;box-shadow:none !important}.n1-logo,.n1-logo *{-webkit-font-smoothing:antialiased !important}"; document.head.append(st);
      return { x: s.left, y: s.top, color: getComputedStyle(a).color };
    });
    const hex = "#" + box.color.match(/\d+/g).slice(0, 3).map((n) => (+n).toString(16).padStart(2, "0")).join("");
    const a = art[`logo-horizontal-${look}`], [x0, y0, x1, y1] = a.ink;
    const clip = { x: box.x + x0 - 2, y: box.y + y0 - 2, width: x1 - x0 + 4, height: y1 - y0 + 4 };
    const live = await page.screenshot({ clip });
    // The drawing goes in the same page at the mark's own (fractional) place, so both are rasterized on one grid
    const drawn = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - 2} ${y0 - 2} ${clip.width} ${clip.height}" width="${clip.width}" height="${clip.height}">${a.draw(hex)}</svg>`;
    await page.evaluate(([svg, x, y]) => {
      document.querySelector(".n1-bar .n1-logo").style.visibility = "hidden";
      const d = document.createElement("div"); d.id = "drawn"; d.innerHTML = svg;
      d.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:99;line-height:0`; document.body.append(d);
    }, [drawn, clip.x, clip.y]);
    const ours = await page.screenshot({ clip });
    await page.evaluate(() => { document.getElementById("drawn").remove(); document.querySelector(".n1-bar .n1-logo").style.visibility = ""; });
    const p2 = page;
    const diff = await p2.evaluate(async ([l, o]) => {
      const load = (b) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = "data:image/png;base64," + b; });
      const [A, B] = await Promise.all([load(l), load(o)]);
      const c = new OffscreenCanvas(A.width, A.height), x = c.getContext("2d");
      x.drawImage(A, 0, 0); const da = x.getImageData(0, 0, A.width, A.height).data;
      x.clearRect(0, 0, A.width, A.height); x.drawImage(B, 0, 0); const db = x.getImageData(0, 0, A.width, A.height).data;
      // A pixel differs only if nothing within one device pixel (a quarter CSS pixel) matches it: the page snaps the
      // mark to whole device pixels and the text does not, so the two can sit a fraction of a pixel apart
      const W = A.width, H = A.height, px = (d, i) => [d[i], d[i + 1], d[i + 2]];
      let sum = 0, over = 0, ink = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = (y * W + x) * 4, a = px(da, i);
        let near = 255;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const b = px(db, ((y + dy) * W + x + dx) * 4);
          near = Math.min(near, Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])));
        }
        sum += near; if (near > 64) over++; if (a[1] < 250 || db[i + 1] < 250) ink++;
      }
      const best = { w: W, h: H, dx: 0, dy: 0, mean: sum / (W * H), over, ink };
      return best;
    }, [live.toString("base64"), ours.toString("base64")]);
    const share = diff.over / diff.ink;
    worst = Math.max(worst, share);
    console.log(`${look}: ${diff.w}x${diff.h} px at 4x, ${diff.over} of ${diff.ink} ink pixels differ by more than 25% from everything within a device pixel (${(share * 100).toFixed(2)}%), mean difference ${diff.mean.toFixed(2)}/255`);
    if (process.env.SHOTS) { writeFileSync(join(process.env.SHOTS, `${look}-live.png`), live); writeFileSync(join(process.env.SHOTS, `${look}-drawn.png`), ours); }
  }
  server.close();
  await browser.close();
  if (worst > 0.01) { console.error("check: the drawn lockup differs from the bar"); process.exit(1); }
  console.log("check: the drawn lockups match the bar");
}

const [cmd, ...args] = process.argv.slice(2);
const run = { set: () => cmdSet(args[0] || "out"), site: () => cmdSite(args[0]), one: () => cmdOne(args), check: cmdCheck }[cmd];
if (!run) { console.error(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 9).join("\n").replace(/^\/\/ ?/gm, "")); process.exit(2); }
run().catch((e) => { console.error(e); process.exit(1); });

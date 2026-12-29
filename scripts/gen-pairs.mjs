// scripts/gen-pairs.mjs - Derives packages/tokens/src/styles/pairs.css from packages/ui/src/pairs.js.
//   node scripts/gen-pairs.mjs         write the stylesheet
//   node scripts/gen-pairs.mjs check   fail if the written file differs from what the table derives
// Each pair gets the token names every neon1 product already reads (site, 1NEON, admin, Bright), set under
// :root[data-pair="<name>"][data-pair-mode="light|dark"], so a product needs only the two attributes, not a palette of its own.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PAIRS, GENERATED } from "../packages/ui/src/pairs.js";
import { rgb, mix, contrast } from "./color.mjs";

const OUT = fileURLToPath(new URL("../packages/tokens/src/styles/pairs.css", import.meta.url));
const trip = (h) => rgb(h).join(" ");
const toward = (c, target, bgs, min) => { let t = 0, out = c; while (t <= 1 && bgs.some((b) => contrast(out, b) < min)) { t += 0.02; out = mix(c, target, t); } return out; };

// Every derived token for one side of one pair
export function derive(side, dark) {
  const { ground: g, ink: i, accent: a } = side, x = side.x || {};
  const surface = dark ? mix(g, "#FFFFFF", 0.05) : mix(g, "#FFFFFF", 0.65);
  const surface2 = dark ? mix(g, "#000000", 0.35) : mix(g, i, 0.06);
  const inkSoft = toward(mix(i, g, 0.18), i, [g, surface, surface2], 7);
  const muted = toward(mix(i, g, 0.32), i, [g, surface, surface2], 4.5);
  const faint = toward(mix(i, g, 0.38), i, [g, surface, surface2], 4.5);
  const accentInk = x.accentInk || (contrast(a, "#FFFFFF") >= contrast(a, g) ? "#FFFFFF" : g);
  const err = toward(dark ? "#FF9A8F" : "#A12B1F", i, [g, surface], 4.5);
  const warn = toward(dark ? "#E8B35A" : "#8A5300", i, [g, surface], 4.5);
  const ok = toward(dark ? "#7CC59A" : "#18692C", i, [g, surface], 4.5);
  const ramp = dark
    ? [mix(a, g, 0.3), mix(a, g, 0.1), mix(a, "#FFFFFF", 0.2), mix(a, "#FFFFFF", 0.4)]
    : [mix(a, "#000000", 0.35), mix(a, "#000000", 0.12), mix(a, "#000000", 0.06), a];
  const blend = side.blend || [a, a];
  const d = {
    ground: g, ink: i, accent: a, accentInk, surface, surface2, inkSoft, muted, faint, err, warn, ok, ramp, blend,
    cardTop: dark ? mix(g, "#FFFFFF", 0.12) : "#FFFFFF", cardBottom: dark ? surface : mix(g, i, 0.04),
    band: dark ? surface : mix(a, "#000000", 0.5), glow: a,
  };
  // A theme can pin any derived role (Sentinel and Matrix pin the exact colors they have always painted)
  return Object.assign(d, x);
}

// Over the rain of a theme with an effects layer (Matrix's landing, [data-rain-screen]) the open menu keeps the theme's dark side in either mode. Anywhere else it follows the mode
const overlay = (name) => {
  const text = block(name, "dark");
  const body = text.slice(text.indexOf("{") + 1, text.lastIndexOf("}")).replace(/^\s*color-scheme:[^;]*;\s*/m, "\n  ");
  return `:root[data-pair="${name}"][data-pair-mode="light"][data-rain-screen] .menu {${body}}\n`;
};

const lifts = (dark, fx, glow) => dark
  ? fx
    ? [`--lift-1: inset 0 1px 0 rgb(${glow} / .1), 0 0 0 1px rgb(${glow} / .05), 0 12px 28px -14px rgb(${glow} / .22); --lift-2: inset 0 1px 0 rgb(${glow} / .16), 0 0 0 1px rgb(${glow} / .1), 0 16px 34px -14px rgb(${glow} / .32);`]
    : ["--lift-1: inset 0 1px 0 rgb(242 244 242 / .06), 0 8px 18px -8px rgb(0 0 0 / .8), 0 22px 40px -20px rgb(0 0 0 / .9); --lift-2: inset 0 1px 0 rgb(242 244 242 / .09), 0 12px 24px -8px rgb(0 0 0 / .85), 0 30px 52px -22px rgb(0 0 0 / .95);"]
  : ["--lift-1: 0 1px 2px rgb(18 36 26 / .06), 0 6px 14px -6px rgb(18 36 26 / .14), 0 18px 36px -20px rgb(18 36 26 / .24); --lift-2: 0 1px 2px rgb(18 36 26 / .07), 0 10px 20px -8px rgb(18 36 26 / .18), 0 28px 48px -22px rgb(18 36 26 / .3);"];

// The third step, for a card that stands off a scrim (the menu's): ink-green on a light side, black on a dark one; Sentinel and the named themes are softer than Matrix
const deep = (dark, fx) => {
  const rgb = dark ? "0 0 0" : "var(--ink-shadow-rgb)";
  const v = dark
    ? fx ? "0 3px 5px rgb(0 0 0 / .82), 0 12px 20px -7px rgb(0 0 0 / .98)" : "0 1px 3px rgb(0 0 0 / .3), 0 6px 22px -8px rgb(0 0 0 / .55)"
    : fx ? "0 2px 4px rgb(var(--deep-shadow-rgb) / .15), 0 12px 20px -8px rgb(var(--deep-shadow-rgb) / .35)" : "0 1px 2px rgb(var(--deep-shadow-rgb) / .06), 0 6px 18px -6px rgb(var(--deep-shadow-rgb) / .16)";
  return `--deep-shadow-rgb: ${rgb}; --lift-deep: ${v};`;
};

// What floats over the page (a product picture, a sign-in card, a dialog, a pop-up). A light side casts the cards' gray shade. On a dark side black on near-black only
// looks like a hole, so the piece gives off light instead: the side's own accent on every side of it, with no offset. Three wide blurs summed fall off without an edge
// and reach the ground at 120px, so a clipping parent needs that much room. No blur layer and nothing to animate
const float = (dark, rgb) => dark
  ? `--lift-float: 0 0 12px rgb(${rgb} / .07), 0 0 40px rgb(${rgb} / .08), 0 0 120px rgb(${rgb} / .16);`
  : "--lift-float: var(--lift-1);";

const block = (name, mode) => {
  const d = derive(PAIRS[name][mode], mode === "dark"), fx = PAIRS[name].effects;
  // The root, and a preview inside the settings dialog (data-pv="harbor.dark"), carry the same role tokens
  const sel = `:root[data-pair="${name}"][data-pair-mode="${mode}"],\n[data-pv="${name}.${mode}"]`;
  // The site paints these on its bar, menu and case layers too, so the same set is repeated on them
  const sub = ":is(.awake, .n1-bar, .menu, .case-layer, .pi-rail)";
  const body = [
    // Every side states its color-scheme, so a product without the effects layer still gets light-dark() and native controls right; a theme with one (Matrix) leaves --void to it
    `color-scheme: ${mode};`,
    `--accent: ${d.accent}; --accent-rgb: ${trip(d.accent)}; --accent-ink: ${d.accentInk}; --accent-soft: rgb(${trip(d.accent)} / ${mode === "dark" ? ".1" : ".08"}); --accent-wash: var(--accent-soft); --focus: ${d.accent}; --leaf: ${d.accent};`,
    `--paper: ${d.ground}; --page: ${d.ground}; --page-rgb: ${trip(d.ground)}; ${fx ? "" : `--void: ${d.ground}; `}--bg: ${d.ground}; --frame: ${d.frame || d.surface2}; --glow: ${d.glow};`,
    `--ink: ${d.ink}; --ink-rgb: ${trip(d.ink)}; --text: ${d.ink}; --ink-soft: ${d.inkSoft}; --muted-ink: ${d.muted}; --muted: ${d.muted}; --faint: ${d.faint};`,
    `--m-ink: ${d.ink}; --m-ink-soft: ${d.inkSoft}; --m-muted: ${d.muted}; --m-faint: ${d.faint};`,
    `--surface: ${d.surface}; --surface-rgb: ${trip(d.surface)}; --surface-2: ${d.surface2}; --panel: ${d.panel || d.surface}; --card-top: ${d.cardTop}; --card-bottom: ${d.cardBottom};`,
    `--line: rgb(${trip(d.ink)} / .14); --line-strong: rgb(${trip(d.ink)} / .6); --field-line: rgb(${trip(d.ink)} / .6); --ctl-line: rgb(${trip(d.ink)} / .6);`,
    `--err: ${d.err}; --red: ${d.err}; --warn: ${d.warn}; --amber: ${d.warn}; --ok: ${d.ok}; --band-bg: ${d.band};`,
    `--l1: ${d.ramp[0]}; --l2: ${d.ramp[1]}; --l3: ${d.ramp[2]}; --l4: ${d.ramp[3]}; --badge-ink: ${d.accentInk};`,
    // The arrow a browser-drawn select shows, in the side's accent: a data URI cannot read a custom property, so each side carries its own
    `--sel-arr: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 95 80'%3E%3Cpolygon points='0,40 37,3 48.03,14.03 29.86,32.2 95,32.2 95,47.8 29.86,47.8 48.03,65.97 37,77' fill='${d.accent.replace("#", "%23")}'/%3E%3C/svg%3E");`,
    // 1 on a dark side: a number a rule can multiply where light-dark() cannot go (a spacing, an opacity)
    `--dark: ${mode === "dark" ? 1 : 0};`,
    // Depth, two steps: a light side lifts with a short contact shadow and a long soft one; a dark side lights its top edge (Matrix's effects layer adds a glow)
    ...(lifts(mode === "dark", fx, trip(d.accent))),
    deep(mode === "dark", fx),
    float(mode === "dark", trip(d.accent)),
    `--accent-blend: linear-gradient(90deg, ${d.blend[0]}, ${d.blend[1]}); --accent-blend-a: ${d.blend[0]}; --accent-blend-b: ${d.blend[1]};`,
  ];
  const text = `${sel},\n:root[data-pair="${name}"][data-pair-mode="${mode}"] ${sub} {\n  ${body.join("\n  ")}\n}\n`;
  // The effects layer (the rain) is drawn dark in both modes, so the root, which owns the canvas, scrollbars and overscroll behind it, reports dark; the body and the page above it keep the side's own scheme
  return mode === "light" && fx ? text + `:root[data-pair="${name}"][data-pair-mode="light"][data-effects] { color-scheme: dark; }\n:root[data-pair="${name}"][data-pair-mode="light"][data-effects] body { color-scheme: light; }\n` : text;
};

export function build() {
  const head = `/* pairs.css - GENERATED by scripts/gen-pairs.mjs from packages/ui/src/pairs.js. Do not edit.
 * The themes (sentinel, matrix, harbor, ember, dusk, ink): each a light and a dark side, palette only. One fixed set of role tokens per side. A product sets
 * data-pair and data-pair-mode on the root (@neon1llc/ui prefs does) and keeps its own layout; Matrix's effects are a separate layer. --accent-blend is a quiet
 * two-stop gradient used only on the bar underline, the primary button, and the settings gear on hover.
 * Both stops pass 3:1 on their ground (packages/tokens/test/pairs.test.js). */
:root { --accent-blend: none; }
`;
  const blocks = GENERATED.flatMap((n) => [block(n, "light"), `@media not print {\n${block(n, "dark")}}\n`, ...(PAIRS[n].effects ? [overlay(n)] : [])]).join("\n");
  // data-rule="blend" is set on the root by the preference store for a theme that draws the blend (PAIRS[theme].rule), so no rule names a theme
  const R = ":root[data-rule]";
  const uses = `
/* The gradient's four places. A pair with no blend (ink) sets both stops to its accent, so these stay one flat color there */
${R} .btn-primary:not(:disabled) { background-image: var(--accent-blend); }
${R} :is(.n1-bar, .bar, header.top, .app-bar)::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: var(--accent-blend); pointer-events: none; }
:where(${R}) :where(.n1-bar, .bar, header.top, .app-bar) { position: relative; } /* zero weight: a bar that is fixed or sticky keeps its own position */
${R} .n1-settings-btn:is(:hover, :focus-visible) { color: transparent; background-image: var(--accent-blend); -webkit-background-clip: text; background-clip: text; }
${R} .n1-settings-btn:is(:hover, :focus-visible) svg { color: var(--accent); }
`;
  return head + "\n" + blocks + uses;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const next = build();
  if (process.argv[2] === "check") {
    let cur = ""; try { cur = readFileSync(OUT, "utf8"); } catch { /* missing */ }
    if (cur !== next) { console.error("pairs.css is out of date; run node scripts/gen-pairs.mjs"); process.exit(1); }
  } else writeFileSync(OUT, next);
}

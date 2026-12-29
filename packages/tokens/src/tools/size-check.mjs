#!/usr/bin/env node
// size-check.mjs - Fails when a product writes its own sizes where the shared ones belong (docs/DESIGN.md, "Size, margins, and text roles").
//   text      a font size written as a number
//   step      a font size that names a step (--fs-*): text names its role (--t-*), and the kind of page decides the step
//   root      a root font size: desktop-scale.mjs sets the only one
//   column    a page-wide max-width written as a number (960px or 60rem and up), not --wrap
//   twice     --ctl-user, --content-user, or --view-k multiplied in by hand: the scope already did; an icon or a drawing takes --k
// Usage: node scripts/size-check.mjs [--update] [--skip=path,path] <dir-or-file>...
// A repo keeps scripts/size-baseline.json for what is still to move, and that list only shrinks. A line may carry a comment "size-ok: why" for a real exception.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative } from "node:path";

const args = process.argv.slice(2), update = args.includes("--update");
const skip = args.filter((a) => a.startsWith("--skip=")).flatMap((a) => a.slice(7).split(","));
const BASE = join(process.cwd(), "scripts/size-baseline.json");
const SKIP = /(^|\/)(node_modules|dist|build|vendor|\.git|coverage)(\/|$)/;
const files = (p) => {
  if (SKIP.test(p) || skip.some((s) => relative(process.cwd(), p) === s)) return [];
  return statSync(p).isDirectory() ? readdirSync(p).flatMap((n) => files(join(p, n))) : [".css", ".tsx", ".jsx"].includes(extname(p)) ? [p] : [];
};
/** Comments blanked out, so line numbers hold */
const bare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
const fixed = (v) => /(?<![\w.-])\d*\.?\d+(px|rem|pt)\b/.test(v.replace(/round\((.*), ?1px\)/g, "$1").replace(/var\([^()]*\)/g, "").replace(/\/\s*[\d.]+(px|rem)?/g, "")) && !/clamp\(|max\(/.test(v);

/** Every hand-written size in one file's text: the rule, the declaration, and its line */
export function sizes(text) {
  const out = [], add = (rule, m) => out.push({ rule, value: m[0].trim().replace(/\s+/g, " "), line: css.slice(0, m.index).split("\n").length });
  const css = bare(text), root = [...css.matchAll(/(?:^|[}\n;])\s*(?:html|:root)(?:\[[^\]]*\]|:[\w-]+(?:\([^()]*\))?)*\s*\{([^{}]*)\}/g)].map((m) => [m.index, m.index + m[0].length]);
  for (const m of css.matchAll(/(?<![\w-])(?:font(?:-size)?\s*:\s*([^;{}]*)|fontSize\s*:\s*["'`]?([\d.]+(?:px|rem)?|[^,;}"'`]*))/g)) {
    const v = m[1] ?? m[2], inRoot = m[1] && root.some(([a, b]) => m.index > a && m.index < b);
    if (inRoot && !/^\s*(inherit|100%)/.test(v)) add("root", m); else if (/var\(--fs-(?:xs|sm|ui|md|base|lg|xl|2xl|3xl)\b/.test(v)) add("step", m); else if (fixed(v) || (m[2] && /^[\d.]+$/.test(v))) add("text", m);
  }
  for (const m of css.matchAll(/(?<![\w-])max-width\s*:\s*([\d.]+)(px|rem)\s*(?=[;}])/g)) if (+m[1] * (m[2] === "rem" ? 16 : 1) >= 960) add("column", m);
  for (const m of css.matchAll(/(?<![\w-])[\w-]+\s*:[^;{}]*\*\s*var\(--(?:ctl-user|content-user|view-k)\b[^;{}]*/g)) add("twice", m);
  const lines = text.split("\n");
  return out.filter((x) => !/size-ok:/.test(lines[x.line - 1]));
}

if (import.meta.main ?? process.argv[1]?.endsWith("size-check.mjs")) {
  const found = args.filter((a) => !a.startsWith("--")).flatMap((r) => files(r)).flatMap((f) => { const rel = relative(process.cwd(), f); return sizes(readFileSync(f, "utf8")).map((x) => ({ ...x, at: `${rel}:${x.line}`, key: `${rel}|${x.value}` })); });
  const counts = {}; for (const x of found) counts[x.key] = (counts[x.key] ?? 0) + 1;
  if (update) { writeFileSync(BASE, JSON.stringify(Object.fromEntries(Object.entries(counts).sort()), null, 1) + "\n"); console.log(`sizes: baseline of ${found.length} still to move`); process.exit(0); }
  const base = existsSync(BASE) ? JSON.parse(readFileSync(BASE, "utf8")) : {}, seen = {};
  const bad = found.filter((x) => (seen[x.key] = (seen[x.key] ?? 0) + 1) > (base[x.key] ?? 0));
  for (const x of bad.slice(0, 40)) console.error(`  ${x.at}  ${x.rule}: ${x.value}`);
  if (bad.length) { console.error(`sizes: ${bad.length} written by hand; use a role (--t-*), --wrap, or --k`); process.exit(1); }
  const less = Object.entries(base).reduce((n, [k, v]) => n + Math.max(0, v - (counts[k] ?? 0)), 0);
  console.log(`sizes: ok (${found.length} still to move${less ? `; ${less} fewer than the baseline, run with --update` : ""})`);
}

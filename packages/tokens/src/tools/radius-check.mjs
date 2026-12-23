#!/usr/bin/env node
// radius-check.mjs - Fails on a corner radius that is not drawn from the shared scale (--r-xs, --r-md, --r-lg, --r-pill, or the --r-in for a nested box).
// Usage: node scripts/radius-check.mjs [--update] <dir-or-file>...   (a repo keeps scripts/radius-baseline.json for what is still to move; the list only shrinks)
// Allowed: 0, inherit, initial, 50% (a circle), 100% on a ring, and any value built from var(--r-*). A line may carry /* radius-ok: why */ for a one-off that is
// not a UI corner (a printed form's pt radius, a drawn picture). Both border-radius and border-*-radius, in .css and in style objects (borderRadius).
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, relative, extname } from "node:path";

const args = process.argv.slice(2);
const update = args.includes("--update");
const roots = args.filter((a) => !a.startsWith("--"));
const BASE = join(process.cwd(), "scripts/radius-baseline.json");
const SKIP = /(^|\/)(node_modules|dist|build|\.git|coverage)(\/|$)/;
const files = (p) => { if (SKIP.test(p)) return []; const s = statSync(p); return s.isDirectory() ? readdirSync(p).flatMap((n) => files(join(p, n))) : [".css", ".tsx", ".ts", ".jsx", ".js", ".html"].includes(extname(p)) ? [p] : []; };
const OK_WORD = /^(0|0px|inherit|initial|unset|50%|100%)$/;
const okValue = (v) => {
  const t = v.trim().replace(/\s*!important$/, "");
  if (!t) return true;
  // every token of the value: a keyword above, a var(--r-*), or calc/max/min/round of those
  return t.split(/\s*\/\s*|\s+(?![^(]*\))/).every((w) => OK_WORD.test(w) || /^var\(--r(-[a-z]+)?(\s*,[^)]*)?\)$/.test(w) || (/^(calc|max|min|clamp|round)\(/.test(w) && /var\(--r(-[a-z]+)?\b/.test(w) && !/\d+(\.\d+)?(px|rem|em|pt)\b(?![^()]*\))/.test(w.replace(/var\([^)]*\)/g, ""))));
};
const found = [];
for (const root of roots) for (const f of files(root)) {
  const rel = relative(process.cwd(), f);
  readFileSync(f, "utf8").split("\n").forEach((line, i) => {
    if (/radius-ok:/.test(line)) return;
    for (const m of line.matchAll(/(?:border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius|borderRadius)\s*[:=]\s*["'`]?([^;"'`}]+)/g)) {
      if (/^\s*var\(--[a-z-]+\)\s*$/.test(m[1]) && !/--r/.test(m[1])) continue; // a custom property set elsewhere
      if (!okValue(m[1])) found.push({ key: `${rel}|${m[1].trim()}`, at: `${rel}:${i + 1}`, value: m[1].trim() });
    }
  });
}
const counts = new Map(); for (const x of found) counts.set(x.key, (counts.get(x.key) ?? 0) + 1);
if (update) { writeFileSync(BASE, JSON.stringify(Object.fromEntries([...counts].sort()), null, 1) + "\n"); console.log(`radius baseline: ${found.length} corner(s) still to move, in ${counts.size} entries`); process.exit(0); }
const base = existsSync(BASE) ? JSON.parse(readFileSync(BASE, "utf8")) : {};
const over = found.filter((x, _, all) => (counts.get(x.key) ?? 0) > (base[x.key] ?? 0) && (x._seen = (x._seen ?? 0) + 1, true));
const seen = new Map(); const bad = [];
for (const x of found) { const n = (seen.get(x.key) ?? 0) + 1; seen.set(x.key, n); if (n > (base[x.key] ?? 0)) bad.push(x); }
const fixed = Object.keys(base).filter((k) => (counts.get(k) ?? 0) < base[k]);
if (bad.length) { console.error(`radius: ${bad.length} corner(s) not drawn from the scale (--r-xs 4, --r-md 8, --r-lg 12, --r-pill):`); for (const x of bad.slice(0, 40)) console.error(`  ${x.at}  ${x.value}`); process.exit(1); }
console.log(`radius: ok (${found.length} still to move${fixed.length ? `; ${fixed.length} baseline entries shrank, run with --update` : ""})`);

#!/usr/bin/env node
// widths-check.mjs - Fails on a window width that is not on the shared list, so a phone layout starts at one width in every product.
// Usage: node scripts/widths-check.mjs [--update] <dir-or-file>...   (a repo keeps scripts/widths-baseline.json for what is still to move; the list only shrinks)
// A width N on the list is written max-width: Npx, and the other side of the same line is min-width: N+1px, so no window gets both or neither. Reads @media and
// matchMedia; a container query answers to its own box and is left alone. A line may carry widths-ok: and why.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative } from "node:path";

/** Small phone, phone, large phone, the phone layout's end, small tablet, tablet, the desktop's start (1024), laptop, wide */
export const WIDTHS = [360, 400, 520, 640, 760, 900, 1023, 1200, 1440];

/** The widths in one line of css or script that are not on the list, as written */
export function offList(line) {
  if (!/@media|matchMedia/.test(line) || /widths-ok:/.test(line)) return [];
  const out = [];
  for (const query of line.matchAll(/@media[^{]*|matchMedia\([^;]*/g)) for (const [said, side, n, unit] of query[0].matchAll(/(min|max)-width:\s*([\d.]+)(px|rem|em)/g)) {
    const w = unit === "px" ? +n : +n * 16;
    if (!WIDTHS.includes(side === "max" ? w : w - 1)) out.push(said.replace(/\s+/g, " "));
  }
  return out;
}

function main(args) {
  const BASE = join(process.cwd(), "scripts/widths-baseline.json");
  const SKIP = /(^|\/)(node_modules|dist|build|\.git|coverage)(\/|$)/;
  const files = (p) => { if (SKIP.test(p)) return []; return statSync(p).isDirectory() ? readdirSync(p).flatMap((n) => files(join(p, n))) : [".css", ".tsx", ".ts", ".jsx", ".js", ".html"].includes(extname(p)) ? [p] : []; };
  const skip = (args.find((a) => a.startsWith("--skip=")) ?? "--skip=").slice(7).split(",").filter(Boolean);
  const found = [];
  for (const root of args.filter((a) => !a.startsWith("--"))) for (const f of files(root)) {
    const rel = relative(process.cwd(), f);
    if (skip.some((s) => rel.startsWith(s))) continue;
    readFileSync(f, "utf8").split("\n").forEach((line, i) => { for (const said of offList(line)) found.push({ key: `${rel}|${said}`, at: `${rel}:${i + 1}`, said }); });
  }
  const counts = new Map(); for (const x of found) counts.set(x.key, (counts.get(x.key) ?? 0) + 1);
  if (args.includes("--update")) { writeFileSync(BASE, JSON.stringify(Object.fromEntries([...counts].sort()), null, 1) + "\n"); console.log(`widths baseline: ${found.length} still to move, in ${counts.size} entries`); return 0; }
  const base = existsSync(BASE) ? JSON.parse(readFileSync(BASE, "utf8")) : {}, seen = new Map();
  const bad = found.filter((x) => { const n = (seen.get(x.key) ?? 0) + 1; seen.set(x.key, n); return n > (base[x.key] ?? 0); });
  const fixed = Object.keys(base).filter((k) => (counts.get(k) ?? 0) < base[k]).length;
  if (bad.length) { console.error(`widths: ${bad.length} not on the list (max-width ${WIDTHS.join(", ")}, or min-width one more):`); for (const x of bad.slice(0, 40)) console.error(`  ${x.at}  ${x.said}`); return 1; }
  console.log(`widths: ok (${found.length} still to move${fixed ? `; ${fixed} baseline entries shrank, run with --update` : ""})`);
  return 0;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) process.exit(main(process.argv.slice(2)));

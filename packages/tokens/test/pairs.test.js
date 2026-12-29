// packages/tokens/test/pairs.test.js - The generated pair stylesheet is current, and every pair passes WCAG AA on both sides:
// 4.5:1 for text, 3:1 for interface parts and the gradient's two stops.

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PAIRS, GENERATED } from "../../ui/src/pairs.js";
import { derive, build } from "../../../scripts/gen-pairs.mjs";
import { contrast, over } from "../../../scripts/color.mjs";

test("pairs.css matches what the table derives", async () => {
  const css = await readFile(new URL("../src/styles/pairs.css", import.meta.url), "utf8");
  assert.equal(css, build());
});

for (const name of GENERATED) for (const mode of ["light", "dark"]) {
  test(`${name} ${mode}: text 4.5:1, interface 3:1`, () => {
    const d = derive(PAIRS[name][mode], mode === "dark");
    const text = [["ink", d.ink], ["ink-soft", d.inkSoft], ["muted", d.muted], ["faint", d.faint], ["accent", d.accent], ["err", d.err], ["warn", d.warn], ["ok", d.ok]];
    for (const bg of [d.ground, d.surface, d.surface2]) for (const [n, c] of text) {
      assert.ok(contrast(c, bg) >= 4.5, `${name} ${mode}: ${n} ${c} on ${bg} is ${contrast(c, bg).toFixed(2)}`);
    }
    assert.ok(contrast(d.accentInk, d.accent) >= 4.5, `${name} ${mode}: text on accent ${contrast(d.accentInk, d.accent).toFixed(2)}`);
    for (const c of d.ramp) assert.ok(contrast(d.accentInk, c) >= 4.5, `${name} ${mode}: badge ink on ${c}`);
    // Field lines and the gradient are interface parts
    assert.ok(contrast(over(d.ink, 0.6, d.ground), d.ground) >= 3, `${name} ${mode}: field line`);
    for (const stop of d.blend) assert.ok(contrast(stop, d.ground) >= 3, `${name} ${mode}: gradient stop ${stop} is ${contrast(stop, d.ground).toFixed(2)}`);
    assert.ok(contrast("#F2F8F2", d.band) >= 4.5 || mode === "dark", `${name}: band text on ${d.band}`);
  });
}

test("a floating piece casts gray on light and the side's own accent on dark", () => {
  const css = build();
  for (const name of GENERATED) for (const mode of ["light", "dark"]) {
    const at = css.indexOf(`[data-pv="${name}.${mode}"]`), side = css.slice(at, css.indexOf("}", at));
    const value = side.match(/--lift-float: ([^;]*);/)[1], accent = side.match(/--accent-rgb: ([^;]*);/)[1];
    if (mode === "light") assert.equal(value, "var(--lift-1)");
    else assert.equal(value.split(`rgb(${accent} /`).length - 1, 3, `${name}: every layer in ${accent}`);
  }
});

test("Matrix's menu is dark in light mode only over the rain", async () => {
  const css = await readFile(new URL("../src/styles/pairs.css", import.meta.url), "utf8");
  const rules = css.match(/^:root\[data-pair="matrix"\][^{]*\.menu \{/gm);
  assert.deepEqual(rules, [':root[data-pair="matrix"][data-pair-mode="light"][data-rain-screen] .menu {']);
});

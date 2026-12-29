// The theme previews in Settings: an effect's glow belongs to the dark side alone
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/settings.js", import.meta.url), "utf8");

test("no light preview glows", () => {
  const glowing = source.split("\n").filter((line) => line.startsWith(".n1-pv") && /(text|box)-shadow: 0 0 \d+px var\(--glow\)/.test(line));
  assert.ok(glowing.length >= 2, "the preview's glow rules are gone");
  for (const rule of glowing) assert.ok(rule.includes('[data-pv$=".dark"]'), `glows in light: ${rule}`);
});

test("cookies come first, every group has an (i), and the last bar holds only the product's own switch", () => {
  const panel = source.slice(source.indexOf("this.dialog.innerHTML = `"), source.indexOf("// Set through CSSOM"));
  const at = (text) => { const i = panel.indexOf(text); assert.ok(i >= 0, `missing: ${text}`); return i; };
  assert.ok(at("data-n1-cookies") < at('label("theme")'), "cookies are not first");
  for (const name of ["cookies", "theme", "mode", "motion"]) at(`about("${name}")`);
  assert.ok(at("n1-extras") < at("panelFoot("), "a product's own rows sit under the fixed bar");
  assert.equal(panel.match(/n1-use/g).length, 1);
});

test("an iPhone's page is held by the panel, not by overflow: hidden, which moves a page at its end", () => {
  assert.match(source, /@supports not \(-webkit-touch-callout: none\) \{ html\.n1-settings-open \{ overflow: hidden; \} \}/);
  assert.match(source, /holdPage\(this\.dialog\)/);
});

test("a browser that blocks storage is told its settings can't be saved, before anything else in the panel", () => {
  const panel = source.slice(source.indexOf("this.dialog.innerHTML = `"), source.indexOf("// Set through CSSOM"));
  assert.ok(panel.indexOf("unsavedNote(") > 0 && panel.indexOf("unsavedNote(") < panel.indexOf("data-n1-cookies"));
  assert.match(source, /unsaved: "[^"]*can't be saved/);
});

test("a product's own input border and outline never reach the size sliders", () => {
  const rule = source.split("\n").find((line) => line.startsWith(".n1-range input[type=range] {"));
  for (const reset of ["border: 0;", "outline: 0;", "min-height: 0;", "padding: 0;"]) assert.ok(rule?.includes(reset), `missing: ${reset}`);
});

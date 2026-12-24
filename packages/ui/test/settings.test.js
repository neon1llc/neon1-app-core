// The theme previews in Settings: an effect's glow belongs to the dark side alone (Pradeep, 2026-12-24)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/settings.js", import.meta.url), "utf8");

test("no light preview glows", () => {
  const glowing = source.split("\n").filter((line) => line.startsWith(".n1-pv") && /(text|box)-shadow: 0 0 \d+px var\(--glow\)/.test(line));
  assert.ok(glowing.length >= 2, "the preview's glow rules are gone");
  for (const rule of glowing) assert.ok(rule.includes('[data-pv$=".dark"]'), `glows in light: ${rule}`);
});

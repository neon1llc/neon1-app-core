// packages/portal/test/menu-css.test.ts - A pressed menu button keeps its own colors under the pointer

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/menu.css", import.meta.url), "utf8");

test("hover never recolors a button that has rolled open", () => {
  const hovers = css.split("\n").filter((line) => line.startsWith(".roll-btn:hover"));
  assert.ok(hovers.length, "the hover rule is gone");
  for (const rule of hovers) assert.match(rule, /:not\([^)]*\.armed\)/);
});

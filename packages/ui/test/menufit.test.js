// packages/ui/test/menufit.test.js - How much room a drop-down gets, and that the hooks are exported.

import { test } from "node:test";
import assert from "node:assert/strict";
import { fitRoom, useMenuFit, useTapOutside } from "../src/index.ts";

test("a menu ends above the visible end of the screen", () => assert.equal(fitRoom(200, 700, []), 488));
test("a menu ends above a bar drawn over the bottom", () => assert.equal(fitRoom(200, 700, [640]), 428));
test("a menu keeps a few rows when there is almost no room", () => assert.equal(fitRoom(380, 400, []), 120));
test("the nearest bar wins", () => assert.equal(fitRoom(100, 800, [700, 500]), 388));
test("the hooks are exported", () => {
  assert.equal(typeof useMenuFit, "function");
  assert.equal(typeof useTapOutside, "function");
});

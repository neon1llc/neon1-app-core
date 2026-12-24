// packages/portal/test/keys.test.ts - When focus rings show and hide, checked with a stand-in page. Putting focus back
// needs layout, so that is checked in a browser.

import { test } from "node:test";
import assert from "node:assert/strict";
import { keyboardRings } from "../src/keys.ts";

// A stand-in for the page: only what the listeners read
class FakeElement extends EventTarget {
  constructor(readonly field: boolean) { super(); }
  matches() { return this.field; }
}

test("rings show on a key that moves focus, not on typing, and a pointer hides them", () => {
  const heard: Record<string, ((e: unknown) => void)[]> = {};
  const root = { dataset: {} as Record<string, string>, hasAttribute: () => false };
  Object.assign(globalThis, {
    document: { documentElement: root, body: {} },
    Element: FakeElement,
    MutationObserver: class { observe() {} },
    addEventListener: (type: string, fn: (e: unknown) => void) => { (heard[type] ??= []).push(fn); },
  });
  keyboardRings();
  const fire = (type: string, e = {}) => heard[type]!.forEach((fn) => fn(e));
  const press = (key: string, field = false) => fire("keydown", { key, target: new FakeElement(field) });

  press("a");
  assert.ok(!("keys" in root.dataset), "a letter shows no rings");
  press("ArrowDown", true);
  assert.ok(!("keys" in root.dataset), "an arrow inside a field moves the caret");
  press("ArrowDown");
  assert.ok("keys" in root.dataset, "an arrow outside a field moves focus");
  fire("pointerdown");
  assert.ok(!("keys" in root.dataset), "a press hides them");
  press("Tab", true);
  assert.ok("keys" in root.dataset, "Tab moves focus from a field too");
});

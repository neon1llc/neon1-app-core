// packages/ui/test/privacy-state.test.js - Essential-switch precedence.

import test from "node:test";
import assert from "node:assert/strict";
import { encodeKeeps, reconcileKeeps, stampKeeps } from "../src/privacy-state.js";

test("legacy disagreements turn every disputed essential switch off", () => {
  for (const cookie of ["on", "s", "p", "sp"]) for (const local of ["on", "s", "p", "sp"]) {
    const value = reconcileKeeps(cookie, local).value;
    for (const code of ["s", "p"]) {
      if (cookie.includes(code) || local.includes(code)) assert.ok(value.includes(code), `${cookie}/${local} lost ${code}`);
    }
  }
});

test("an off written without a time by an older page is never undone by a dated on", () => {
  assert.deepEqual(reconcileKeeps("sp", "on.200"), { value: "sp", at: 200 });
  assert.deepEqual(reconcileKeeps("on.200", "p"), { value: "p", at: 200 });
  assert.deepEqual(reconcileKeeps("on", "s.200"), { value: "s", at: 200 });
});

test("the newest timestamped choice wins across hosts", () => {
  assert.deepEqual(reconcileKeeps("on.200", "sp.100"), { value: "on", at: 200 });
  assert.deepEqual(reconcileKeeps("sp.100", "on.200"), { value: "on", at: 200 });
  assert.deepEqual(reconcileKeeps("s.300", "p.300"), { value: "sp", at: 300 });
});

test("a fresh choice gets a timestamp newer than the reconciled record", () => {
  const prior = reconcileKeeps("sp.200", "on.150");
  const next = stampKeeps("on", prior, 200);
  assert.deepEqual(next, { value: "on", at: 201 });
  assert.equal(encodeKeeps(next), "on.201");
});

test("storage counts as blocked when it throws, is missing, or is empty and refuses a write, not when it is only full", async () => {
  const { storageBlocked } = await import("../src/privacy-state.js");
  const refuse = () => { throw new Error("QuotaExceededError"); };
  assert.equal(storageBlocked({ get localStorage() { throw new Error("SecurityError"); } }), true);
  assert.equal(storageBlocked({ localStorage: null }), true);
  assert.equal(storageBlocked({ localStorage: { length: 0, setItem: refuse, removeItem() {} } }), true);
  assert.equal(storageBlocked({ localStorage: { length: 3, setItem: refuse, removeItem() {} } }), false);
  assert.equal(storageBlocked({ localStorage: { length: 0, setItem() {}, removeItem() {} } }), false);
});

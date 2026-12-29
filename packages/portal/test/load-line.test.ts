// packages/portal/test/load-line.test.ts - What the loading line shows, and when, with the clock stood in

import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createLoadLine } from "../src/load-line.tsx";

const settled = () => new Promise<void>((r) => setImmediate(r));
function setup(reduced = false) {
  mock.timers.reset();
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  return createLoadLine(() => reduced);
}
const piece = () => { let ok!: () => void, no!: () => void; const p = new Promise<void>((a, b) => { ok = a; no = () => b(new Error("no")); }); p.catch(() => {}); return { p, ok, no }; };

test("a section ready within 150 ms leaves the line alone", () => {
  const line = setup();
  line.begin();
  mock.timers.tick(100);
  line.done();
  mock.timers.tick(1000);
  assert.equal(line.state().phase, "rest");
});

test("it moves as pieces arrive, never backwards, and fills only when done", async () => {
  const line = setup(true);
  line.begin();
  const a = piece(), b = piece();
  line.track(a.p); line.track(b.p);
  mock.timers.tick(150);
  const start = line.state().value;
  a.ok(); await settled();
  const half = line.state().value;
  assert.ok(half > start);
  line.track(piece().p);
  assert.equal(line.state().value, half);
  b.ok(); await settled();
  assert.ok(line.state().value <= 0.9);
  line.done();
  assert.deepEqual(line.state(), { phase: "filling", value: 1 });
  mock.timers.tick(250);
  assert.equal(line.state().phase, "rest");
});

test("creeps between pieces, but not with reduced motion, and stays short of full", () => {
  for (const reduced of [false, true]) {
    const line = setup(reduced);
    line.begin();
    mock.timers.tick(150);
    const start = line.state().value;
    mock.timers.tick(60_000);
    assert.equal(line.state().value > start, !reduced);
    assert.ok(line.state().value < 0.91);
  }
});

test("another section mid-load starts over at once, and the old one's pieces don't count", async () => {
  const line = setup(true);
  line.begin();
  const old = piece();
  line.track(old.p);
  mock.timers.tick(150);
  line.begin();
  assert.equal(line.state().phase, "loading");
  const start = line.state().value;
  line.track(piece().p);
  old.ok(); await settled();
  assert.equal(line.state().value, start);
});

test("after a failed piece it rests without filling", async () => {
  const line = setup();
  line.begin();
  const a = piece();
  line.track(a.p);
  mock.timers.tick(150);
  a.no(); await settled();
  line.done();
  assert.equal(line.state().phase, "rest");
});

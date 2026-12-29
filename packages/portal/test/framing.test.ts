// packages/portal/test/framing.test.ts - How far the view moves for a step, and where a thought sits.

import { test } from "node:test";
import assert from "node:assert/strict";
import { drawn, seat, settle, type Box } from "../src/walkthrough/framing.ts";

const area: Box = { left: 10, top: 160, right: 380, bottom: 780 };
const row = (top: number, height: number, left = 20, right = 360): Box => ({ left, top, right, bottom: top + height });
const hits = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test("nothing scrolls when the step already shows", () => {
  assert.equal(settle([row(200, 400), row(500, 44)], area), 0);
});

test("one move brings the whole step in when it fits", () => {
  const by = settle([row(600, 400), row(950, 44)], area);
  assert.ok(600 - by >= area.top && 1000 - by <= area.bottom);
});

test("the thing used comes first when the rest is too tall", () => {
  const button = row(1400, 44), by = settle([row(300, 1200), button], area);
  assert.ok(button.top - by >= area.top && button.bottom - by <= area.bottom);
});

test("a thing taller than the screen shows its top", () => {
  assert.equal(settle([row(900, 1000)], area), 740);
});

test("a thought covers neither the thing used, its question, nor the cursor", () => {
  const field = row(480, 50), question = row(380, 80), size = { w: 240, h: 60 }, at = { x: 90, y: 508 };
  const { left, top } = seat(size, at, [field, question], area), box = { left, top, right: left + size.w, bottom: top + size.h };
  assert.ok(!hits(box, field) && !hits(box, question));
  assert.ok(box.left >= area.left && box.right <= area.right && box.top >= area.top && box.bottom <= area.bottom);
});

test("it sits above a button at the foot of the screen", () => {
  const button = row(730, 44), { top } = seat({ w: 240, h: 60 }, { x: 90, y: 754 }, [button], area);
  assert.ok(top + 60 < 754 && top + 60 - button.top < 4);
});

test("a thought never leaves the pointer: it is right under or right over it, and reaches it sideways", () => {
  const tall = row(300, 400), size = { w: 230, h: 58 };
  for (const x of [30, 120, 200, 370]) for (const y of [200, 320, 500, 690, 760]) {
    const { left, top } = seat(size, { x, y }, [tall], area);
    const off = Math.max(top - y, y - (top + size.h));
    assert.ok(off > 0 && off <= 30, `${off}px off at ${x},${y}`);
    assert.ok(x >= left - 12 && x <= left + size.w + 12, `beside at ${x},${y}`);
    assert.ok(left >= area.left && left + size.w <= area.right);
  }
});

test("a thought stays off the button beside the field, though plain words go under it", () => {
  const field = row(463, 44), button = { ...row(520, 44), weight: 10 }, line = row(400, 18), size = { w: 230, h: 58 };
  const { top } = seat(size, { x: 260, y: 474 }, [field], area, [button, line]);
  assert.ok(top + size.h <= field.top);
});

test("a label kept for screen readers is nothing to keep in view", () => {
  assert.equal(drawn({ width: 1, height: 1 }), false);
  assert.equal(drawn({ width: 0, height: 20 }), false);
  assert.equal(drawn({ width: 86, height: 21 }), true);
});

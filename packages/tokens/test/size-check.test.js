import test from "node:test";
import assert from "node:assert/strict";
import { sizes } from "../src/tools/size-check.mjs";

const rules = (css) => sizes(css).map((x) => x.rule);

test("hand-written sizes are found, each by its rule", () => {
  assert.deepEqual(rules("a { font-size: 14px; }"), ["text"]);
  assert.deepEqual(rules("a { font: 600 1rem/1.4 var(--sans); }"), ["text"]);
  assert.deepEqual(rules(":root { font-size: 18px; }"), ["root"]);
  assert.deepEqual(rules(".page { max-width: 1280px; }"), ["column"]);
  assert.deepEqual(rules(".i { width: calc(18px * var(--ctl-user)); }"), ["twice"]);
});

test("steps, roles, fluid headlines, queries, and marked exceptions pass", () => {
  assert.deepEqual(rules(`a { font: 600 var(--t-item)/1.4 var(--sans); } h1 { font-size: clamp(2rem, 5vw, 4rem); }
    @media (max-width: 1040px) { .page { max-width: var(--wrap); width: calc(18px * var(--k, 1)); } }
    /* font-size: 12px */ .print { font-size: 9pt; } /* size-ok: paper */`), []);
});

test("text names a role, not a step", () => {
  assert.deepEqual(rules("a { font: 500 var(--fs-ui)/1.4 var(--sans); }"), ["step"]);
  assert.deepEqual(rules("a { font-size: var(--t-body); width: var(--fs-md); }"), []);
});

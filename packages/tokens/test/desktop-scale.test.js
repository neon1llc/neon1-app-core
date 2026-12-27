import test from "node:test";
import assert from "node:assert/strict";
import { scaleCss, scaleQuery, DESKTOP } from "../src/tools/desktop-scale.mjs";

test("px becomes rem; hairlines, strings, urls, and comments stay", () => {
  assert.equal(scaleCss('a{margin:-8px 24px;border:1px solid;content:"8px";background:url(a-8px.png)}/* 8px */'),
    'a{margin:-0.5rem 1.5rem;border:1px solid;content:"8px";background:url(a-8px.png)}/* 8px */');
});

test("width queries follow the desktop size", () => {
  assert.equal(scaleQuery("(max-width: 1040px)"), `(max-width: 1560.5px) and ${DESKTOP}, (max-width: 1040px) and (not (${DESKTOP}))`);
  assert.equal(scaleQuery("(prefers-reduced-motion: reduce)"), "(prefers-reduced-motion: reduce)");
});

test("the --view-k steps keep their widths", () => {
  const rule = "@media (min-width: 1200px) and (pointer: fine) { :root { --view-k: 1.0667; } }";
  assert.equal(scaleCss(rule), rule);
});

test("window-sized text grows with the rest", () => {
  assert.equal(scaleCss("h1{font-size:clamp(32px, 5vw, 56px)}"), "h1{font-size:clamp(2rem, calc(5vw * var(--u, 1)), 3.5rem)}");
});

test("a query can name its own desktop width", () => {
  assert.equal(scaleCss("/* desktop-width: 1180px */\n@media (max-width: 1040px) { a { display: none } }"),
    `@media (max-width: 1180px) and ${DESKTOP}, (max-width: 1040px) and (not (${DESKTOP})) /*scaled*/{ a { display: none } }`);
});

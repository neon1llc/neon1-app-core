import test from "node:test";
import assert from "node:assert/strict";
import { scaleCss, scaleQuery, DESKTOP, ROOT_SIZE } from "../src/tools/desktop-scale.mjs";

test("px becomes rem; hairlines, strings, urls, and comments stay", () => {
  assert.equal(scaleCss('a{margin:-8px 24px;border:1px solid;content:"8px";background:url(a-8px.png)}/* 8px */'),
    'a{margin:-0.5rem 1.5rem;border:1px solid;content:"8px";background:url(a-8px.png)}/* 8px */');
});

test("width queries follow the desktop size", () => {
  assert.equal(scaleQuery("(max-width: 1040px)"), `(max-width: 1279px) and ${DESKTOP}, (max-width: 1040px) and (not (${DESKTOP}))`);
  assert.equal(scaleQuery("(prefers-reduced-motion: reduce)"), "(prefers-reduced-motion: reduce)");
});

test("the side margins start at the desktop's own width", () => {
  const rule = "@media (min-width: 1024px) and (pointer: fine) { :root { --side: 1.5in; } }";
  assert.equal(scaleCss(rule), rule);
});

test("window-sized text grows with the rest", () => {
  assert.equal(scaleCss("h1{font-size:clamp(32px, 5vw, 56px)}"), "h1{font-size:clamp(2rem, calc(5vw * var(--u, 1)), 3.5rem)}");
});

test("a query can name its own desktop width", () => {
  assert.equal(scaleCss("/* desktop-width: 1180px */\n@media (max-width: 1040px) { a { display: none } }"),
    `@media (max-width: 1180px) and ${DESKTOP}, (max-width: 1040px) and (not (${DESKTOP})) /*scaled*/{ a { display: none } }`);
});

test("the root is .94 of the written size to a 1440px window and never past 1.18", () => {
  const [low, rem, vw, high] = ROOT_SIZE.match(/[\d.]+/g).map(Number);
  const root = (w) => Math.min(Math.max(low * .16, rem * 16 + vw * w / 100), high * .16);
  assert.equal(root(1280), 15);
  assert.ok(Math.abs(root(1440) - 15) < .05 && Math.abs(root(1728) - 16.7) < .05 && Math.abs(root(1920) - 17.8) < .05 && root(3840) <= 18.8);
});

test("a product made for reading has a larger rem on every screen, and px keeps its size", () => {
  const css = scaleCss("a { margin: 18px }", { root: true, base: 18 });
  assert.match(css, /margin: 1rem/);
  assert.match(css, /:where\(:root\) \{ font-size: 112\.5%; \}/);
  assert.ok(css.includes(`calc(${ROOT_SIZE} * 1.125)`));
});

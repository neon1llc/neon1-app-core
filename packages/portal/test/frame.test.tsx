// packages/portal/test/frame.test.tsx - The frame's markup, focus mode and menu arrow keys, rendered without a browser.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { Content, MenuList, MenuRow, MenuSep, Scrim, Shell, Side, SkipLink, TabBar, Top, TopOverflow, menuArrows } from "../src/index.ts";

// A side menu with one row, for tests that only vary its props
const side = (props = {}) => h(Side, { head: h("a", { className: "brand" }, "x"), ...props }, h(MenuList, null, h(MenuRow, { label: "Home", href: "#home" })));

test("a plain Shell draws the plain frame and leaves no attributes", () => {
  const out = html(h(Shell, null, h("p", null, "page")));
  assert.equal(out, '<div class="shell"><p>page</p></div>');
});

test("mini and signed-out are classes in the order the stylesheets know", () => {
  assert.match(html(h(Shell, { mini: true, signedOut: true }, null)), /^<div class="shell mini signed-out">/);
});

test("reading settings are root attributes only", () => {
  const out = html(h(Shell, { look: "studio", text: 24, motion: "reduce", contrast: "high", print: true }, null));
  for (const a of ['data-look="studio"', 'data-text="24"', 'data-motion="reduce"', 'data-contrast="high"', "data-print"]) assert.ok(out.includes(a), a);
  assert.ok(!out.includes("style="), "no inline styles");
});

test("no theme name is built in", () => {
  assert.ok(!/sentinel|matrix/i.test(html(h(Shell, null, side()))));
});

test("the skip link is the first stop and points at the page", () => {
  const out = html(h(Shell, null, h(SkipLink, null), side(), h(Content, null, "x")));
  assert.ok(out.indexOf('class="skip"') < out.indexOf("<aside"));
  assert.match(out, /href="#main"/);
  assert.match(out, /<main class="content" id="main" tabindex="-1">/);
});

test("the menu is a labelled landmark; switcher and footer are drawn only when passed", () => {
  const bare = html(side());
  assert.match(bare, /<aside class="side" aria-label="Menu">/);
  assert.ok(!bare.includes("menu-footer") && !bare.includes("org-full"));
  const full = html(side({ switcher: h("div", { className: "org-full" }, "org"), footer: h("a", null, "site"), open: true }));
  assert.ok(full.includes("org-full") && full.includes('class="menu-footer"') && full.includes("side open"));
});

test("the current row has aria-current and its class; the others have neither", () => {
  const out = html(h(MenuList, null, h(MenuRow, { label: "A", href: "#a", current: true }), h(MenuRow, { label: "B", href: "#b" })));
  assert.equal((out.match(/aria-current="page"/g) ?? []).length, 1);
  assert.match(out, /<a href="#a" class="active" aria-current="page">/);
});

test("rows take optional badges and group separators", () => {
  const out = html(h(MenuList, null, h(MenuSep, null, "Teaching"), h(MenuRow, { label: "Marking", href: "#m", badge: 4 }), h(MenuRow, { label: "Plain", href: "#p" })));
  assert.match(out, /<li class="sep"><span class="lbl gl"><span class="gt">Teaching<\/span><\/span><\/li>/);
  assert.equal((out.match(/class="badge"/g) ?? []).length, 1);
});

test("asChild puts the row on the app's own link", () => {
  const link = h("a", { href: "/x", className: "routed", "data-tour": "t" });
  const out = html(h(MenuRow, { label: "X", asChild: true, current: true }, link));
  assert.match(out, /<a [^>]*href="\/x"/);
  assert.ok(out.includes("routed") && out.includes("active") && out.includes('aria-current="page"') && out.includes('data-tour="t"') && out.includes('class="lbl"'));
});

test("the bar draws its slots in order and only those passed", () => {
  const out = html(h(Top, { brand: h("i", null, "b"), menuButton: h("button", null, "m"), crumbs: "c" }, h("span", null, "search"), h("span", null, "bell")));
  assert.ok(out.indexOf("<i>b</i>") < out.indexOf("<button>m</button>"));
  assert.ok(out.indexOf("search") < out.indexOf("bell"));
  assert.ok(!html(h(Top, { menuButton: null })).includes("search"));
});

test("a phone's overflow collects controls in one disclosure with a 44px-able summary", () => {
  const out = html(h(TopOverflow, { label: "More" }, h("span", null, "reading")));
  assert.match(out, /<details class="top-more"><summary aria-label="More">More<\/summary><div class="top-more-list"><span>reading<\/span><\/div><\/details>/);
});

test("focus mode hides and inerts the menu, bar and tab bar, and puts the app's exit first", () => {
  const out = html(h(Shell, { focus: true, exit: h("button", null, "Leave focus") }, side(), h(Top, { menuButton: null }), h(TabBar, null, "t")));
  assert.ok(out.includes("data-focus"));
  assert.ok(out.indexOf("Leave focus") < out.indexOf("<aside"));
  for (const tag of ["<aside", "<header", "<nav"]) {
    const el = out.slice(out.indexOf(tag), out.indexOf(">", out.indexOf(tag)));
    assert.ok(/hidden/.test(el) && /inert/.test(el), tag);
  }
});

test("outside focus mode nothing is hidden or inert", () => {
  const out = html(h(Shell, null, side(), h(Top, { menuButton: null }), h(TabBar, null, "t")));
  assert.ok(!/ hidden(=| |>)| inert(=| |>)/.test(out));
});

test("the tab bar and scrim keep their markup", () => {
  assert.equal(html(h(TabBar, null, "x")), '<nav class="tabbar" aria-label="Main">x</nav>');
  assert.equal(html(h(Scrim, { open: false, onClose() {} })), '<div class="scrim closing" aria-hidden="true"></div>');
});

// A menu's arrow keys, on stand-ins for the elements it reads
function menu(open: boolean) {
  const stops = ["a", "b", "c"].map((id) => ({ id, closest: () => null, getAttribute: () => null, getClientRects: () => [1], focused: false, focus() { this.focused = true; } }));
  const el = { classList: { contains: () => open }, querySelectorAll: () => stops } as unknown as HTMLElement;
  return { el, stops };
}
// Sends one key to the menu and reports whether the menu took it
const press = (el: HTMLElement, target: unknown, key: string) => {
  let prevented = false;
  menuArrows({ key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, currentTarget: el, target, preventDefault() { prevented = true; } } as never);
  return prevented;
};
// node has no DOM, so menuArrows' Element checks need a stand-in class
(globalThis as { Element?: unknown }).Element ??= class {};

test("arrow keys step between rows, Home and End jump, and a closed menu ignores them", () => {
  const { el, stops } = menu(true);
  Object.setPrototypeOf(stops[0], (globalThis as { Element: { prototype: object } }).Element.prototype);
  assert.ok(press(el, stops[0], "ArrowDown")); assert.ok(stops[1].focused);
  assert.ok(press(el, stops[0], "End")); assert.ok(stops[2].focused);
  const shut = menu(false);
  assert.equal(press(shut.el, shut.stops[0], "ArrowDown"), false);
});

test("scrolls={false} puts the rows straight in the menu", () => {
  const out = html(h(Side, { head: "h", scrolls: false }, h("i", null, "row")));
  assert.ok(!out.includes("side-scroll"));
  assert.ok(out.includes("<i>row</i>"));
});

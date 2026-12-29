// packages/ui/test/scroll.test.js - Spots per history entry: kept, restored while a page grows, and left alone once the reader moves.

import test from "node:test";
import assert from "node:assert/strict";
import { createScrollMemory, entryId } from "../src/scroll.js";

function fakeBrowser() {
  const store = new Map(), listeners = new Map(), frames = [];
  const on = (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]);
  const off = (type, fn) => listeners.set(type, (listeners.get(type) ?? []).filter((x) => x !== fn));
  const page = { top: 0, tall: 500 };
  globalThis.sessionStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  globalThis.history = { state: null, scrollRestoration: "auto", replaceState(state) { this.state = state; } };
  globalThis.window = { addEventListener: on, removeEventListener: off };
  globalThis.document = { addEventListener: on, removeEventListener: off, body: {}, visibilityState: "visible" };
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  globalThis.cancelAnimationFrame = () => { frames.length = 0; };
  const scroller = { top: () => page.top, to: (y) => { page.top = Math.min(y, page.tall); }, height: () => page.tall };
  return {
    store, page, scroller,
    fire: (type, event) => { for (const fn of listeners.get(type) ?? []) fn(event); },
    frame: (now) => { for (const fn of frames.splice(0)) fn(now); },
  };
}

test("an entry gets one id and keeps it", () => {
  fakeBrowser();
  const first = entryId("key");
  assert.equal(first.fresh, true);
  assert.deepEqual(entryId("key"), { id: first.id, fresh: false });
});

test("a spot is kept per entry, across a reload, and only the newest are kept", () => {
  const { store, page, scroller, fire } = fakeBrowser();
  const memory = createScrollMemory({ storageKey: "t", keep: 2, scroller });
  for (const [key, top] of [["a", 10], ["b", 20], ["c", 30]]) {
    const stop = memory.follow(key, {});
    page.top = top;
    fire("scroll", { target: document });
    stop();
  }
  assert.deepEqual(JSON.parse(store.get("t")), { b: 20, c: 30 });
  assert.equal(createScrollMemory({ storageKey: "t", scroller }).get("c"), 30);
});

test("a spot is held while the page grows", () => {
  const { page, scroller, frame } = fakeBrowser();
  const memory = createScrollMemory({ storageKey: "t", scroller, stillMs: 100 });
  memory.set("a", 900);
  memory.follow("a", { target: 900 });
  assert.equal(page.top, 500, "as far as the page reaches");
  page.tall = 2000;
  frame(performance.now() + 10);
  assert.equal(page.top, 900);
  assert.equal(memory.get("a"), 900, "a short page never replaces the spot");
});

test("the reader's own move ends the restoring", () => {
  const { page, scroller, fire, frame } = fakeBrowser();
  const memory = createScrollMemory({ storageKey: "t", scroller });
  memory.follow("a", { target: 400 });
  fire("touchstart");
  page.top = 40;
  fire("scroll", { target: document });
  frame(performance.now() + 10);
  assert.equal(page.top, 40);
  assert.equal(memory.get("a"), 40);
});

test("an inner list's scrolling and an entry that has left the screen are ignored", () => {
  const { page, scroller, fire } = fakeBrowser();
  const memory = createScrollMemory({ storageKey: "t", scroller });
  let here = true;
  memory.follow("a", { current: () => here });
  page.top = 70;
  fire("scroll", { target: {} });
  assert.equal(memory.get("a"), undefined);
  here = false;
  fire("scroll", { target: document });
  assert.equal(memory.get("a"), undefined);
});

test("a spot the page no longer reaches opens at the top when asked", () => {
  const { page, scroller, frame } = fakeBrowser();
  const memory = createScrollMemory({ storageKey: "t", scroller });
  memory.follow("a", { target: 900, orTop: true });
  assert.equal(page.top, 500);
  frame(performance.now() + 6000);
  assert.equal(page.top, 0);
});

test("a page back from the browser's cache reads the spots written since it was left", () => {
  const { store, scroller, fire } = fakeBrowser();
  const memory = createScrollMemory({ storageKey: "t", scroller });
  memory.attach();
  memory.set("a", 10);
  memory.flush();
  store.set("t", JSON.stringify({ a: 10, b: 20 }));
  fire("pageshow", { persisted: true });
  assert.equal(memory.get("b"), 20);
});

test("a page shown again from the browser's cache at the top is put back, and the top is not kept", () => {
  const { page, scroller, fire } = fakeBrowser();
  const memory = createScrollMemory({ storageKey: "t", scroller });
  memory.attach();
  memory.follow("a", {});
  page.top = 300;
  fire("scroll", { target: document });
  fire("pagehide", { persisted: true });
  page.top = 0;
  fire("scroll", { target: document });
  assert.equal(memory.get("a"), 300);
  fire("pageshow", { persisted: true });
  assert.equal(page.top, 300);
});

test("where the body scrolls, restoring a spot takes the #element out of the address", () => {
  const { scroller } = fakeBrowser();
  let url;
  globalThis.location = { hash: "#card", pathname: "/p", search: "?q=1" };
  globalThis.history.replaceState = (state, title, to) => { url = to; };
  document.getElementById = (id) => (id === "card" ? {} : null);
  let body = false;
  document.documentElement = { classList: { contains: () => body } };
  const memory = createScrollMemory({ storageKey: "t", scroller });
  memory.follow("a", { target: 100 })();
  assert.equal(url, undefined, "a window that scrolls itself keeps its address");
  body = true;
  memory.follow("a", { target: 100 })();
  assert.equal(url, "/p?q=1");
  delete globalThis.location;
});

test("the few pixels a page moves as it is swapped out are not kept", () => {
  const { page, scroller, fire } = fakeBrowser();
  const memory = createScrollMemory({ storageKey: "t", scroller });
  memory.follow("a", {});
  page.top = 300;
  fire("scroll", { target: document });
  fire("pageswap");
  page.top = 292;
  fire("scroll", { target: document });
  assert.equal(memory.get("a"), 300);
});

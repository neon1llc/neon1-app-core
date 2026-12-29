// packages/portal/test/walkthrough.test.ts - What the walkthrough player decides before it plays: which chapters, from where, and what
// it says. Playing itself needs a page, so each app checks that by playing every walkthrough in a browser.

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Host, Show } from "../src/walkthrough/player.ts";

// The module listens to the page as it loads, so a stand-in is there first
Object.assign(globalThis, { document: { addEventListener() {}, documentElement: {}, body: {} }, HTMLDialogElement: class {}, HTMLElement: class {}, Element: class {}, MutationObserver: class { observe() {} } });
const { Player } = await import("../src/walkthrough/player.ts");

const kept = new Map<string, string>();
const host = {
  calm: () => false, speedKey: "speed",
  store: () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }),
} as unknown as Host;
const run = async () => {};
const show: Show = {
  id: "full", title: "The full story", blurb: "", length: "about 9 minutes",
  sections: [{ id: "one", title: "One", who: "Nadia, parent", run }, { id: "two", title: "Two", run }, { id: "three", title: "Three", who: "Theo, 10", run }],
};

test("a plain address plays every chapter from the first", () => {
  const p = new Player(host, show);
  assert.deepEqual(p.sections.map((s) => s.id), ["one", "two", "three"]);
  assert.equal(p.focused, false);
  assert.equal(p.resumeAt, undefined);
  assert.equal(p.view.who, "Nadia, parent");
});

test("a refresh comes back to its chapter with the whole story around it", () => {
  const p = new Player(host, show, { at: "two" });
  assert.equal(p.sections.length, 3);
  assert.equal(p.resumeAt, 1);
  assert.equal(p.view.title, "Two");
});

test("a link to one chapter plays that one, says so, and leaves the story as it was", () => {
  const p = new Player(host, show, { at: "three", alone: true, intro: (t) => [`Only ${t}`], recap: "More in the full story." });
  assert.deepEqual(p.sections.map((s) => s.id), ["three"]);
  assert.equal(p.focused, true);
  assert.deepEqual(p.show.intro?.text, ["Only Three"]);
  assert.equal(p.show.recap, "More in the full story.");
  assert.equal(p.view.who, "Theo, 10");
  assert.equal(show.sections.length, 3);
});

test("a chapter nobody wrote plays the whole story", () => {
  assert.equal(new Player(host, show, { at: "gone", alone: true }).sections.length, 3);
});

test("a saved speed is kept, and one from the old scale is not", () => {
  kept.set("speed", "2:1.5");
  assert.equal(new Player(host, show).speed, 1.5);
  kept.set("speed", "0.75");
  assert.equal(new Player(host, show).speed, 1);
});

test("an app's own pace slows every wait at 1x, and leaves another app's alone", () => {
  const wait = (h: Host) => (new Player(h, show) as unknown as { pace(ms: number): number }).pace(1000);
  assert.equal(Math.round(wait({ ...host, pace: 0.7 }) / wait(host) * 100), 143);
});

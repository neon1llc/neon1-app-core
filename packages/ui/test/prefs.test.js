// packages/ui/test/prefs.test.js - The preference record: cookie format, shared default with a per-product override, both directions.

import test from "node:test";
import assert from "node:assert/strict";
import { parse, serialize, resolve, createPrefs, clean } from "../src/prefs.js";

function fakeEnv(host = "dev.neon1.tech", jar = { value: "" }, store = new Map()) {
  const attrs = new Map(), style = new Map();
  const root = { setAttribute: (k, v) => attrs.set(k, v), getAttribute: (k) => attrs.get(k) ?? null, removeAttribute: (k) => attrs.delete(k), style: { setProperty: (k, v) => style.set(k, v) } };
  return {
    attrs, style, jar, store,
    host: () => host,
    cookie: () => jar.value,
    setCookie: (s) => { jar.value = s.split(";")[0]; },
    get: (k) => store.get(k) ?? null, set: (k, v) => store.set(k, v), del: (k) => store.delete(k),
    systemDark: () => false, systemReduced: () => false, root: () => root, emit: () => {},
  };
}

test("the cookie round-trips and the older two-part form still parses", () => {
  assert.equal(serialize({ theme: "harbor", mode: "dark", scale: 110, motion: "reduced" }), "harbor.dark.110.r");
  assert.equal(serialize({ theme: "harbor", mode: "dark", scale: 60, motion: "full" }), "harbor.dark.060.f");
  assert.deepEqual(parse("harbor.dark.110.r"), { theme: "harbor", mode: "dark", scale: 110, content: 100, motion: "reduced" });
  assert.deepEqual(parse("harbor.dark.1125.r"), { theme: "harbor", mode: "dark", scale: 110, content: 100, motion: "reduced" }, "an older half step snaps to the nearest 10");
  assert.deepEqual(parse("harbor.dark.112.r"), { theme: "harbor", mode: "dark", scale: 110, content: 100, motion: "reduced" }, "an older 112 snaps to the nearest step");
  assert.equal(serialize({ theme: "ink", mode: "light", scale: 90, content: 170, motion: "full" }), "ink.light.090.f.c170");
  assert.deepEqual(parse("ink.light.090.f.c170"), { theme: "ink", mode: "light", scale: 90, content: 170, motion: "full" });
  assert.equal(parse("ink.light.050.f.c500").content, 150, "content clamps to its range");
  assert.equal(parse("harbor.dark.150").scale, 150);
  assert.equal(parse("harbor.dark.0875").scale, 90);
  assert.deepEqual(parse("matrix.light"), { theme: "matrix", mode: "light", scale: 100, content: 100, motion: "full" });
  assert.equal(parse("neon.dark"), null);
  assert.deepEqual(clean({ theme: "nope", scale: "wide" }), { theme: "sentinel", mode: "light", scale: 100, content: 100, motion: "full" });
});

test("system mode follows the device; every theme is a palette, the structure is separate", () => {
  assert.deepEqual(resolve({ theme: "ember", mode: "system" }, true), { style: "sentinel", effects: null, rule: true, dark: true, pair: "ember", scale: 100, content: 100, reduced: false, theme: "ember" });
  assert.equal(resolve({ theme: "matrix", mode: "light" }).pair, "matrix");
  assert.equal(resolve({ theme: "matrix", mode: "light" }).style, "matrix");
});

test("shared default: a change in one product shows in another", () => {
  const jar = { value: "" }, store = new Map();
  const site = createPrefs({ product: "site", env: fakeEnv("neon1.tech", jar, new Map(store)) });
  site.set({ theme: "dusk", mode: "dark", scale: 130 });
  assert.match(jar.value, /^n1_look=dusk\.dark\.130\.f$/);
  const admin = createPrefs({ product: "admin", env: fakeEnv("admin.dev.neon1.tech", jar, new Map()) });
  assert.deepEqual(admin.get(), { theme: "dusk", mode: "dark", scale: 130, content: 100, motion: "full" });
});

test("override both directions: own record ignores the shared one, off returns to it", () => {
  const jar = { value: "n1_look=harbor.light.100.f" }, store = new Map();
  const env = fakeEnv("neon1.tech", jar, store);
  const site = createPrefs({ product: "site", env });
  assert.equal(site.isOverride(), false);
  site.setOverride(true);
  site.set({ theme: "ember", mode: "dark" });
  assert.equal(jar.value, "n1_look=harbor.light.100.f", "an override never writes the shared record");
  assert.equal(site.get().theme, "ember");
  // another product, same store of cookies, has no override: it still shows the shared record
  const other = createPrefs({ product: "onenon", env: fakeEnv("neon1.tech", jar, new Map()) });
  assert.equal(other.get().theme, "harbor");
  site.setOverride(false);
  assert.equal(site.get().theme, "harbor");
  site.set({ theme: "ink" });
  assert.match(jar.value, /^n1_look=ink\./, "with the override off a change writes the shared record");
  assert.equal(other.get().theme, "ink");
});

test("apply sets the pair, size and motion on the root; every theme, matrix and sentinel too, sets the palette", () => {
  const env = fakeEnv();
  const p = createPrefs({ env });
  p.set({ theme: "harbor", mode: "dark", scale: 110, content: 130, motion: "reduced" });
  assert.equal(env.attrs.get("data-pair"), "harbor");
  assert.equal(env.attrs.get("data-pair-mode"), "dark");
  assert.equal(env.attrs.get("data-motion"), "off");
  assert.equal(env.style.get("--ctl-user"), "1.1");
  p.set({ theme: "matrix", motion: "full" });
  assert.equal(env.attrs.get("data-pair"), "matrix");
  assert.equal(env.attrs.has("data-motion"), false);
});

test("older keys are written so a page not yet moved still follows, and read when no record exists", () => {
  const env = fakeEnv();
  createPrefs({ env }).set({ theme: "matrix", mode: "dark" });
  assert.equal(env.store.get("neon1.style"), "matrix");
  assert.equal(env.store.get("neon1.mode"), "dark");
  const legacy = new Map([["neon1.style", "matrix"], ["neon1.mode", "dark"]]);
  assert.deepEqual(createPrefs({ env: fakeEnv("localhost", { value: "" }, legacy) }).get(), { theme: "matrix", mode: "dark", scale: 100, content: 100, motion: "full" });
});

test("hasRecord is false until something was chosen, then true, and an override counts", () => {
  const env = fakeEnv();
  const p = createPrefs({ product: "1neon", env });
  assert.equal(p.hasRecord(), false);
  p.set({ mode: "dark" });
  assert.equal(p.hasRecord(), true);
  const env2 = fakeEnv("localhost", { value: "" }, new Map([["neon1.style", "matrix"]]));
  assert.equal(createPrefs({ env: env2 }).hasRecord(), false);
  const p2 = createPrefs({ product: "x", env: env2 });
  p2.setOverride(true);
  assert.equal(p2.hasRecord(), true);
});

test("look.js flags match the palettes in pairs.js", async () => {
  const { PAIRS } = await import("../src/pairs.js");
  const { EFFECTS, RULED, THEMES } = await import("../src/look.js");
  for (const t of THEMES) {
    assert.equal(PAIRS[t].effects || null, EFFECTS[t] || null, `${t} effects`);
    assert.equal(!!PAIRS[t].rule, RULED.includes(t), `${t} rule`);
  }
});

// packages/ui/test/keeps.test.js - Preference storage behavior when display preferences are switched back on.

import assert from "node:assert/strict";
import test from "node:test";
import { keeps, setKeeps } from "../src/prefs.js";

function storage(values = {}) {
  const data = new Map(Object.entries(values));
  return {
    get length() { return data.size; },
    key(index) { return [...data.keys()][index] ?? null; },
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
  };
}

test("turning preferences back on restores the saved shared look cookie", () => {
  const cookies = new Map([["n1_keep", "p"]]);
  const writes = [];
  const g = {
    location: { hostname: "site.neon1.tech" },
    localStorage: storage({
      "neon1.privacy.keep": "p",
      "neon1.prefs": JSON.stringify({ theme: "harbor", mode: "dark", scale: 120, content: 130, motion: "reduced" }),
    }),
    sessionStorage: storage(),
    document: {
      get cookie() { return [...cookies].map(([key, value]) => `${key}=${value}`).join("; "); },
      set cookie(value) { writes.push(value); const [pair] = value.split(";"); const [key, val] = pair.split("="); if (value.includes("Max-Age=0")) cookies.delete(key); else cookies.set(key, val); },
    },
  };

  setKeeps("preferences", true, g);

  assert.match(cookies.get("n1_keep"), /^on\.\d+$/);
  assert.equal(cookies.get("n1_look"), "harbor.dark.120.r.c130");
  assert.ok(writes.some((value) => value.startsWith("n1_look=harbor.dark.120.r.c130;") && value.includes("Domain=neon1.tech")));
});

test("turning preferences off keeps the freshest shared record for this tab and restores it", () => {
  const cookies = new Map([["n1_keep", "on.100"], ["n1_look", "ember.dark.120.r.c130"]]);
  const writes = [];
  const g = {
    location: { hostname: "site.neon1.tech" },
    localStorage: storage({
      "neon1.privacy.keep": "on.100",
      "neon1.prefs": JSON.stringify({ theme: "harbor", mode: "light", scale: 100, content: 100, motion: "full" }),
      "work-layout:main": "wide",
    }),
    sessionStorage: storage(),
    document: {
      get cookie() { return [...cookies].map(([key, value]) => `${key}=${value}`).join("; "); },
      set cookie(value) { writes.push(value); const [pair] = value.split(";"); const [key, val] = pair.split("="); if (value.includes("Max-Age=0")) cookies.delete(key); else cookies.set(key, val); },
    },
  };

  setKeeps("preferences", false, g);
  assert.match(cookies.get("n1_keep"), /^p\.\d+$/);
  assert.equal(cookies.has("n1_look"), false);
  assert.equal(JSON.parse(g.sessionStorage.getItem("neon1.prefs")).theme, "ember");
  assert.equal(g.sessionStorage.getItem("work-layout:main"), "wide");
  setKeeps("preferences", true, g);
  assert.match(cookies.get("n1_keep"), /^on\.\d+$/);
  assert.equal(cookies.get("n1_look"), "ember.dark.120.r.c130");
});

test("a newer shared host choice beats this host's stale mirror", () => {
  const g = {
    location: { hostname: "site.neon1.tech" },
    localStorage: storage({ "neon1.privacy.keep": "sp.100" }),
    sessionStorage: storage(),
    document: { cookie: "n1_keep=on.200" },
  };

  assert.equal(keeps("sessions", g), true);
  assert.equal(g.localStorage.getItem("neon1.privacy.keep"), "on.200");
});

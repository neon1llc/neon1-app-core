// packages/signup-guard/test/guard.test.mjs - Refusals, the owner's lists, the refresh, and review requests.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Guard, memoryStore, normalizeEmail } from "../src/index.js";

// Stands in for the Public Suffix List, whole enough to be believed
const PSL = ["co.uk", "london.museum", ...Array.from({ length: 1000 }, (_, i) => `s${i}.test`)].join("\n") + "\n// ===END ICANN DOMAINS===\nddns.net\n";
const fresh = () => new Guard(memoryStore(), { fallback: (kind) => (kind === "temporary" ? ["mailinator.com", "gmail.com"] : ["evil.example"]) });

test("one spelling per address", () => {
  assert.equal(normalizeEmail(" J.Doe+x@GoogleMail.com "), "jdoe@gmail.com");
  assert.equal(normalizeEmail("a.b+c@Example.com"), "a.b@example.com");
  assert.equal(normalizeEmail("+x@example.com"), "+x@example.com");
});

test("blocked addresses match their variants", async () => {
  const g = fresh();
  await g.block("jane.doe@gmail.com", "owner", "asked");
  assert.equal(await g.check("JaneDoe+1@gmail.com"), "blocked");
  assert.equal(await g.check("other@gmail.com"), undefined);
  await g.unblock("janedoe@gmail.com", "owner");
  assert.equal(await g.check("jane.doe@gmail.com"), undefined);
});

test("lists, subdomains, the owner's entries, and forwarding", async () => {
  const g = fresh();
  assert.equal(await g.check("a@mail.mailinator.com"), "temporary");
  assert.equal(await g.check("a@evil.example"), "malicious");
  assert.equal(await g.check("+a@evil.example"), "malicious");
  await g.setDomain("mailinator.com", "allow", "owner");
  assert.equal(await g.check("a@mail.mailinator.com"), undefined);
  assert.equal(await g.check("a@duck.com"), undefined);
  await g.setBlockForwarding(true, "owner");
  assert.equal(await g.check("a@duck.com"), "forwarding");
});

test("an unreadable table still answers from the bundled list", async () => {
  const broken = { get: async () => { throw new Error("down"); } };
  const g = new Guard(broken, { fallback: (kind) => (kind === "temporary" ? ["mailinator.com"] : []) });
  assert.equal(await g.check("a@mailinator.com"), "temporary");
  assert.equal(await g.check("a@gmail.com"), undefined);
});

test("a refresh replaces the list and a bad one keeps it", async () => {
  const g = fresh();
  const serve = (text) => async (url) => ({ ok: true, text: async () => (url.includes("publicsuffix") ? PSL : text) });
  await g.refresh(serve("# c\nthrow.example\ngmail.com\n"));
  assert.equal(await g.check("a@throw.example"), "malicious");
  const results = await g.refresh(serve(""));
  assert.ok(results.temporary.error);
  g.lists.clear();
  assert.equal(await g.check("a@throw.example"), "malicious");
});

test("a review request is kept only for a refused address, and allowing it lets in that address alone", async () => {
  const g = fresh();
  assert.equal(await g.appeal({ name: "A", email: "a@gmail.com" }, "1neon"), false);
  assert.equal(await g.appeal({ name: "A", email: "a@mailinator.com" }, "1neon"), true);
  const [request] = (await g.overview()).appeals;
  await g.closeAppeal(request.id, "allowed", "owner");
  assert.equal(await g.check("A+tag@mailinator.com"), undefined);
  assert.equal(await g.check("b@mailinator.com"), "temporary");
  assert.deepEqual((await g.overview()).allowed.map((a) => a.email), ["a@mailinator.com"]);
  await g.removeAllow("a@mailinator.com", "owner");
  assert.equal(await g.check("a@mailinator.com"), "temporary");
});

test("the latest of block and allow wins for an address", async () => {
  const g = fresh();
  await g.block("a@mailinator.com", "owner");
  assert.equal(await g.appeal({ name: "A", email: "a@mailinator.com" }, "1neon"), true);
  await g.closeAppeal((await g.overview()).appeals[0].id, "allowed", "owner");
  assert.equal(await g.check("a@mailinator.com"), undefined);
  await g.block("a@mailinator.com", "owner");
  assert.equal(await g.check("a@mailinator.com"), "blocked");
  assert.deepEqual((await g.overview()).allowed, []);
});

test("the history expires after a year", async () => {
  const store = memoryStore();
  const g = new Guard(store, { now: () => new Date("2026-12-29T00:00:00Z") });
  await g.block("a@example.test", "owner");
  assert.equal((await store.query("LOG"))[0].ttl, Date.parse("2027-12-29T00:00:00Z") / 1000);
});

test("a request past the day's caps keeps nothing and says so", async () => {
  const g = fresh();
  for (let i = 0; i <= 50; i++) await g.block(`p${i}@example.test`, "owner");
  assert.equal(await g.appeal({ name: "A", email: "p0@example.test" }, "1neon"), true);
  assert.equal(await g.appeal({ name: "A", email: "p0@example.test" }, "1neon"), true);
  assert.equal(await g.appeal({ name: "A", email: "p0@example.test" }, "1neon"), false);
  for (let i = 1; i < 49; i++) await g.appeal({ name: "A", email: `p${i}@example.test` }, "1neon");
  assert.equal(await g.appeal({ name: "A", email: "p50@example.test" }, "1neon"), false);
  assert.equal((await g.overview()).appeals.length, 50);
});

test("a registry suffix on a list refuses nobody, from the bundled copy or a refresh", async () => {
  const g = new Guard(memoryStore(), { fallback: () => ["co.uk"] });
  assert.equal(await g.check("a@client.co.uk"), undefined);
  const serve = async (url) => ({ ok: true, text: async () => (url.includes("publicsuffix") ? PSL : "co.uk\nlondon.museum\nddns.net\nthrow.example\n") });
  await g.refresh(serve);
  g.lists.clear();
  assert.equal((await g.list("temporary")).has("london.museum"), false);
  assert.equal(await g.check("a@host.ddns.net"), "malicious");
});

test("a list that jumps in size is held until someone accepts it, and nothing is taken without the suffix list", async () => {
  const g = fresh();
  const serve = (names) => async (url) => ({ ok: true, text: async () => (url.includes("publicsuffix") ? PSL : names.join("\n")) });
  await g.refresh(serve(["a.example", "b.example", "c.example", "d.example", "e.example"]));
  const more = ["a.example", "b.example", "c.example", "d.example", "e.example", "f.example", "client.example"];
  assert.match((await g.refresh(serve(more))).temporary.error, /held/);
  g.lists.clear();
  assert.equal(await g.check("a@client.example"), undefined);
  assert.equal((await g.refresh(serve(more), { allowGrowth: true })).temporary.count, 7);
  const noList = async (url) => (url.includes("publicsuffix") ? { ok: false, status: 500 } : { ok: true, text: async () => more.join("\n") });
  assert.ok((await g.refresh(noList)).temporary.error);
});

test("a cut or thin suffix list is not believed", async () => {
  for (const text of ["co.uk\n", PSL.split("// ===END")[0]]) {
    const g = fresh();
    const results = await g.refresh(async (url) => ({ ok: true, text: async () => (url.includes("publicsuffix") ? text : "throw.example\n") }));
    assert.match(results.temporary.error, /suffix list/);
  }
});

// packages/signup-guard/test/guard.test.mjs - Refusals, the owner's lists, the refresh, and review requests.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Guard, memoryStore, normalizeEmail } from "../src/index.js";

const fresh = () => new Guard(memoryStore(), { fallback: (kind) => (kind === "temporary" ? ["mailinator.com", "gmail.com"] : ["evil.example"]) });

test("one spelling per address", () => {
  assert.equal(normalizeEmail(" J.Doe+x@GoogleMail.com "), "jdoe@gmail.com");
  assert.equal(normalizeEmail("a.b+c@Example.com"), "a.b@example.com");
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
  const serve = (text) => async () => ({ ok: true, text: async () => text });
  await g.refresh(serve("# c\nthrow.example\ngmail.com\n"));
  assert.equal(await g.check("a@throw.example"), "malicious");
  const results = await g.refresh(serve(""));
  assert.ok(results.temporary.error);
  g.lists.clear();
  assert.equal(await g.check("a@throw.example"), "malicious");
});

test("a review request is kept only for a refused address, and allowing it lifts the refusal", async () => {
  const g = fresh();
  assert.equal(await g.appeal({ name: "A", email: "a@gmail.com" }, "1neon"), false);
  assert.equal(await g.appeal({ name: "A", email: "a@mailinator.com" }, "1neon"), true);
  const [request] = (await g.overview()).appeals;
  await g.closeAppeal(request.id, "allowed", "owner");
  assert.equal(await g.check("a@mailinator.com"), undefined);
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

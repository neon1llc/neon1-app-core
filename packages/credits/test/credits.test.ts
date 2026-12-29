// packages/credits/test/credits.test.ts - Ledger, pricing and metering behavior.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Credits, MemoryCreditStore, KvCreditStore, costOf, metered, quote, report, feeFor, validTopUp, TOP_UPS, MICRO, INFRA_PER_CALL, statement, typicalCost, type Converser } from "../src/index.ts";

const HAIKU = "us.anthropic.claude-haiku-4-5-20251001-v1:0";
const fake = (inTok = 2000, outTok = 1000): Converser & { calls: number } => ({
  calls: 0,
  async converse() { this.calls++; return { text: "ok", inputTokens: inTok, outputTokens: outTok }; },
});
const setup = (cfg = { freeMonthly: 250_000, freePool: 2_000_000 }, now = new Date("2026-12-22T12:00:00Z")) => {
  let t = now;
  const store = new MemoryCreditStore();
  return { store, credits: new Credits(store, cfg, () => t), advance: (d: Date) => { t = d; } };
};

test("cost rounds up each part and adds the infrastructure share", () => {
  const c = costOf(HAIKU, 2000, 1000);
  assert.equal(c.bedrock, 2000 + 5000);
  assert.equal(c.total, 7000 + INFRA_PER_CALL);
  assert.equal(costOf(HAIKU, 1, 1).bedrock, 6);
});

test("an unknown model has no price", () => assert.throws(() => costOf("nope", 1, 1)));

test("card top-up: charge minus Stripe's fee leaves the credit, to the cent", () => {
  const q = quote(10 * MICRO, "card");
  assert.equal(q.charge, 10_610_000);
  assert.equal(q.fee, feeFor("card", q.charge));
  assert.ok(q.credit >= 10 * MICRO && q.credit - 10 * MICRO < 10_000);
  assert.ok(q.feeShare < 0.06);
});

test("bank top-up costs less than card and its fee is capped at $5", () => {
  assert.ok(quote(10 * MICRO, "bank").charge < quote(10 * MICRO, "card").charge);
  const big = quote(1000 * MICRO, "bank");
  assert.equal(big.fee, 5 * MICRO);
  assert.equal(big.credit, 1000 * MICRO);
});

test("a top-up below the minimum is refused", () => assert.throws(() => quote(4 * MICRO, "card")));

test("the smallest top-up and the presets keep the fee small and the credit exact", () => {
  assert.deepEqual(TOP_UPS, [5, 10, 20, 50].map((d) => d * MICRO));
  const card = quote(5 * MICRO, "card");
  assert.equal(card.charge, 5_460_000);
  assert.equal(card.credit, 5 * MICRO);
  assert.equal(quote(5 * MICRO, "bank").charge, 5_040_000);
});

test("custom amounts are whole dollars between the minimum and maximum", () => {
  for (const ok of [5, 7, 37, 500]) assert.equal(validTopUp(ok * MICRO), true);
  for (const bad of [4, 501, 7.5, -10, 0]) assert.equal(validTopUp(bad * MICRO), false);
  assert.equal(validTopUp(5_000_001), false);
  assert.equal(validTopUp("10"), false);
});

test("quotes never leave less than asked, across many amounts", () => {
  for (let d = 10; d <= 500; d += 7) for (const m of ["card", "bank"] as const) {
    const q = quote(d * MICRO, m);
    assert.ok(q.credit >= d * MICRO);
    assert.ok(q.credit - d * MICRO < 20_000, `${m} ${d}`);
  }
});

test("first look grants the month's free allowance exactly once", async () => {
  const { credits } = setup();
  assert.equal((await credits.balance("a")).free, 250_000);
  assert.equal((await credits.balance("a")).free, 250_000);
});

test("free credit is spent before purchased credit", async () => {
  const { credits } = setup();
  await credits.purchase("a", "cs_1", 10_610_000, 307_690 + 2_310, "card");
  const r = await metered(credits, "a", "g1", { model: HAIKU, system: "s", prompt: "p", maxTokens: 500, converser: fake() });
  assert.ok(r.ok);
  assert.equal((await credits.balance("a")).paid, 10_300_000);
  assert.equal((await credits.balance("a")).free, 250_000 - r.cost.total);
});

test("a call that outruns the free allowance takes the rest from purchased credit", async () => {
  const { credits } = setup({ freeMonthly: 5_000, freePool: 2_000_000 });
  await credits.purchase("a", "cs_1", 10_610_000, 310_000, "card");
  const r = await metered(credits, "a", "g1", { model: HAIKU, system: "s", prompt: "p", maxTokens: 500, converser: fake() });
  assert.ok(r.ok);
  const b = await credits.balance("a");
  assert.equal(b.free, 0);
  assert.equal(b.paid, 10_300_000 - (r.cost.total - 5_000));
});

test("with nothing left the call is refused before the model runs", async () => {
  const { credits } = setup({ freeMonthly: 1_000, freePool: 2_000_000 });
  const c = fake();
  const r = await metered(credits, "a", "g1", { model: HAIKU, system: "s", prompt: "p", maxTokens: 500, converser: c });
  assert.equal(r.ok, false);
  assert.equal(c.calls, 0);
});

test("the global pool stops free spend for everyone, and purchased credit still works", async () => {
  const { credits } = setup({ freeMonthly: 250_000, freePool: 20_000 });
  assert.ok((await metered(credits, "a", "g1", { model: HAIKU, system: "s", prompt: "p", maxTokens: 100, converser: fake(2000, 1000) })).ok);
  // 7,025 used of 20,000; a second account can still use free credit until the pool ends
  assert.ok((await metered(credits, "b", "g2", { model: HAIKU, system: "s", prompt: "p", maxTokens: 100, converser: fake(2000, 1000) })).ok);
  assert.ok((await metered(credits, "c", "g3", { model: HAIKU, system: "s", prompt: "p", maxTokens: 100, converser: fake(2000, 1000) })).ok);
  const dry = await metered(credits, "d", "g4", { model: HAIKU, system: "s", prompt: "p", maxTokens: 100, converser: fake() });
  assert.equal(dry.ok, false);
  await credits.purchase("d", "cs_9", 10_610_000, 310_000, "card");
  assert.ok((await metered(credits, "d", "g5", { model: HAIKU, system: "s", prompt: "p", maxTokens: 100, converser: fake() })).ok);
});

test("charging the same generation twice counts once", async () => {
  const { credits } = setup();
  const cost = costOf(HAIKU, 1000, 500);
  await credits.charge("a", "g1", cost);
  await credits.charge("a", "g1", cost);
  assert.equal((await credits.balance("a")).free, 250_000 - cost.total);
});

test("a retried payment adds balance once", async () => {
  const { credits } = setup();
  assert.equal(await credits.purchase("a", "cs_1", 10_610_000, 310_000, "card"), true);
  assert.equal(await credits.purchase("a", "cs_1", 10_610_000, 310_000, "card"), false);
  assert.equal((await credits.balance("a")).paid, 10_300_000);
});

test("free credit expires at month end; paid credit stays", async () => {
  const { credits, advance } = setup();
  await credits.purchase("a", "cs_1", 10_610_000, 310_000, "card");
  await credits.balance("a");
  advance(new Date("2027-01-02T00:00:00Z"));
  const b = await credits.balance("a");
  assert.equal(b.paid, 10_300_000);
  assert.equal(b.free, 250_000);
});

test("a model failure charges nothing", async () => {
  const { credits } = setup();
  const boom: Converser = { async converse() { throw new Error("denied"); } };
  await assert.rejects(metered(credits, "a", "g1", { model: HAIKU, system: "s", prompt: "p", maxTokens: 100, converser: boom }));
  assert.equal((await credits.balance("a")).free, 250_000);
});

test("report shows zero margin across purchases, usage, fee adjustments and a refund", async () => {
  const { credits, store } = setup({ freeMonthly: 0, freePool: 2_000_000 });
  const q = quote(10 * MICRO, "card");
  await credits.purchase("a", "cs_1", q.charge, q.fee, "card");
  // Stripe kept 5,000 more than quoted
  await credits.adjustFee("a", "cs_1", q.fee, q.fee + 5_000);
  const r = await metered(credits, "a", "g1", { model: HAIKU, system: "s", prompt: "p", maxTokens: 500, converser: fake() });
  assert.ok(r.ok);
  await credits.refund("a", "asked");
  await credits.purchase("b", "cs_2", q.charge, q.fee, "card");
  const rep = report(await store.forMonth("2026-12"), "2026-12");
  assert.equal(rep.margin, 0);
  assert.equal(rep.collected, 2 * q.charge);
  assert.equal(rep.stripeFees, 2 * q.fee + 5_000);
  assert.equal(rep.paidCost, r.cost.total);
  assert.equal(rep.calls, 1);
});

test("the key-value store keeps entries by account and by month, and a lost race on the pool retries", async () => {
  const rows = new Map<string, any>();
  let raced = false;
  const table = {
    async get(pk: string, sk: string) { return rows.get(`${pk}|${sk}`); },
    async put(item: any, guard?: any) {
      const cur = rows.get(`${item.pk}|${item.sk}`);
      if (guard && "absent" in guard && cur) return false;
      if (guard && "version" in guard && cur?.version !== guard.version) return false;
      if (item.pk === "CPOOL" && !raced && cur) { raced = true; return false; }
      rows.set(`${item.pk}|${item.sk}`, item);
      return true;
    },
    async query(pk: string, prefix = "") { return [...rows.values()].filter((r) => r.pk === pk && r.sk.startsWith(prefix)); },
    async byIndex(g: string) { return [...rows.values()].filter((r) => r.gsi1pk === g); },
  };
  const store = new KvCreditStore(table);
  const credits = new Credits(store, undefined, () => new Date("2026-12-22T00:00:00Z"));
  await credits.charge("a", "g1", costOf(HAIKU, 1000, 500));
  await credits.charge("b", "g2", costOf(HAIKU, 1000, 500));
  assert.equal((await store.forMonth("2026-12")).length, 4);
  assert.equal(await store.pool("2026-12"), 2 * costOf(HAIKU, 1000, 500).total);
  assert.equal((await store.forAccount("a")).length, 2);
});

test("reserve holds the worst case, settle charges real tokens, release gives it back", async () => {
  const { credits } = setup();
  const r = await credits.reserve({ accountId: "a", feature: "bright.interactive", model: HAIKU, inputTokens: 3000, maxOutputTokens: 2000 });
  assert.ok(r.ok);
  assert.equal(r.heldMicros, costOf(HAIKU, 3000, 2000).total);
  assert.equal(r.balanceMicros, 250_000 - r.heldMicros);
  const s = await credits.settle({ reservationId: r.reservationId, usage: { inputTokens: 2900, outputTokens: 800 } });
  assert.equal(s.chargedMicros, costOf(HAIKU, 2900, 800).total);
  assert.equal(s.balanceMicros, 250_000 - s.chargedMicros);
  const r2 = await credits.reserve({ accountId: "a", feature: "x", model: HAIKU, inputTokens: 3000, maxOutputTokens: 2000 });
  assert.ok(r2.ok);
  await credits.release({ reservationId: r2.reservationId });
  assert.equal((await credits.balance("a")).free, 250_000 - s.chargedMicros);
  const r3 = await credits.reserve({ accountId: "a", feature: "x", model: HAIKU, inputTokens: 3000, maxOutputTokens: 2000 });
  assert.ok(r3.ok);
  assert.equal(r3.balanceMicros, 250_000 - s.chargedMicros - r3.heldMicros);
});

test("open holds count against the balance so parallel calls cannot overspend", async () => {
  const { credits } = setup({ freeMonthly: 20_000, freePool: 2_000_000 });
  const a = await credits.reserve({ accountId: "a", feature: "x", model: HAIKU, inputTokens: 2000, maxOutputTokens: 2000 });
  const b = await credits.reserve({ accountId: "a", feature: "x", model: HAIKU, inputTokens: 2000, maxOutputTokens: 2000 });
  assert.ok(a.ok);
  assert.equal(b.ok, false);
});

test("refusals say why: ceiling, balance, or switched off", async () => {
  const cap = setup({ freeMonthly: 250_000, freePool: 1_000 });
  const c = await cap.credits.reserve({ accountId: "a", feature: "x", model: HAIKU, inputTokens: 1000, maxOutputTokens: 1000 });
  assert.ok(!c.ok && c.reason === "global_cap");
  const empty = setup({ freeMonthly: 0, freePool: 2_000_000, topUpUrl: "/bright/credits" } as any);
  const e = await empty.credits.reserve({ accountId: "a", feature: "x", model: HAIKU, inputTokens: 1000, maxOutputTokens: 1000 });
  assert.ok(!e.ok && e.reason === "insufficient" && e.topUpUrl === "/bright/credits");
  const off = setup({ freeMonthly: 1, freePool: 1, enabled: false } as any);
  const o = await off.credits.reserve({ accountId: "a", feature: "x", model: HAIKU, inputTokens: 1, maxOutputTokens: 1 });
  assert.ok(!o.ok && o.reason === "disabled");
});

test("cache reads and writes are priced apart from plain input", () => {
  const plain = costOf(HAIKU, 1000, 0);
  const cached = costOf(HAIKU, 0, 0, 1000, 0);
  assert.ok(cached.bedrock < plain.bedrock);
  assert.ok(costOf(HAIKU, 0, 0, 0, 1000).bedrock > plain.bedrock);
});

test("entriesSince walks every month from the first", async () => {
  const { credits, advance } = setup();
  await credits.purchase("a", "cs_1", 10_610_000, 310_000, "card");
  advance(new Date("2027-02-03T00:00:00Z"));
  await credits.purchase("a", "cs_2", 10_610_000, 310_000, "card");
  assert.equal((await credits.entriesSince("2026-12")).length, 2);
});

test("Trin's model is priced, and embedded tokens add their own small cost", () => {
  const qwen = "qwen.qwen3-next-80b-a3b";
  const plain = costOf(qwen, 6000, 700);
  assert.equal(plain.bedrock, 840 + 840);
  const searched = costOf(qwen, 6000, 700, 0, 0, 36_000);
  assert.equal(searched.bedrock - plain.bedrock, 720);
});

test("settle charges embedded tokens too", async () => {
  const credits = new Credits(new MemoryCreditStore(), undefined, () => new Date("2026-12-22T12:00:00Z"));
  const r = await credits.reserve({ accountId: "a", feature: "trin", model: "qwen.qwen3-next-80b-a3b", inputTokens: 7000, maxOutputTokens: 700 });
  assert.ok(r.ok);
  if (!r.ok) return;
  const s = await credits.settle({ reservationId: r.reservationId, usage: { inputTokens: 5000, outputTokens: 400, embedTokens: 10_000 } });
  assert.equal(s.chargedMicros, costOf("qwen.qwen3-next-80b-a3b", 5000, 400, 0, 0, 10_000).total);
});

// One guarded row map, like DynamoDB: a put loses when the version moved
const guardedTable = () => {
  const rows = new Map<string, any>();
  const later = () => new Promise((r) => setTimeout(r, Math.random() * 3));
  return {
    rows,
    async get(pk: string, sk: string) { await later(); return structuredClone(rows.get(`${pk}|${sk}`)); },
    async put(item: any, guard?: any) {
      await later();
      const old = rows.get(`${item.pk}|${item.sk}`);
      if (guard?.absent && old) return false;
      if (guard && "version" in guard && old?.version !== guard.version) return false;
      rows.set(`${item.pk}|${item.sk}`, structuredClone(item));
      return true;
    },
    async query(pk: string, prefix = "") { await later(); return [...rows.values()].filter((r) => r.pk === pk && r.sk.startsWith(prefix)); },
    async byIndex(pk: string) { return [...rows.values()].filter((r) => r.gsi1pk === pk); },
  };
};

test("calls that start together can't set aside more than the balance", async () => {
  const table = guardedTable();
  const held = costOf(HAIKU, 1000, 500).total;
  const credits = new Credits(new KvCreditStore(table), { freeMonthly: held * 3, freePool: 15_000_000 }, () => new Date("2026-12-22T00:00:00Z"));
  const call = () => credits.reserve({ accountId: "a", feature: "f", model: HAIKU, inputTokens: 1000, maxOutputTokens: 500 });
  const all = await Promise.all(Array.from({ length: 10 }, call));
  const ok = all.filter((r) => r.ok);
  assert.equal(ok.length, 3);
  // A failed call gives its share back, and a finished one leaves nothing on hold
  await credits.release({ reservationId: (ok[0] as { reservationId: string }).reservationId });
  assert.equal((await call()).ok, true);
  await credits.settle({ reservationId: (ok[1] as { reservationId: string }).reservationId, usage: { inputTokens: 1000, outputTokens: 500 } });
  assert.equal((await call()).ok, false);
  assert.equal(Object.keys(table.rows.get("CREDITS#a|GATE").holds).length, 2);
});

test("a hold an earlier version wrote only to the ledger still counts", async () => {
  const { credits, store } = setup();
  const held = costOf(HAIKU, 1000, 500).total;
  await store.append({ id: "hold:old~a", sub: "a", kind: "hold", bucket: "paid", micro: 0, at: "2026-12-22T11:59:00.000Z", month: "2026-12", ref: { held: 250_000 - held + 1 } });
  assert.equal((await credits.reserve({ accountId: "a", feature: "f", model: HAIKU, inputTokens: 1000, maxOutputTokens: 500 })).ok, false);
});

test("a retry with the same request id is refused while running and after it was charged", async () => {
  const { credits } = setup();
  const ask = { accountId: "a", feature: "trin", model: "us.anthropic.claude-haiku-4-5-20251001-v1:0", inputTokens: 100, maxOutputTokens: 100, requestId: "r1" };
  const first = await credits.reserve(ask);
  assert.ok(first.ok);
  const again = await credits.reserve(ask);
  assert.equal(again.ok ? "" : again.reason, "duplicate");
  await credits.settle({ reservationId: first.reservationId, usage: { inputTokens: 100, outputTokens: 50 } });
  const after = await credits.reserve(ask);
  assert.equal(after.ok ? "" : after.reason, "duplicate");
});

test("a failed call can be retried with the same request id and is charged once", async () => {
  const { credits } = setup();
  const ask = { accountId: "a", feature: "trin", model: "us.anthropic.claude-haiku-4-5-20251001-v1:0", inputTokens: 100, maxOutputTokens: 100, requestId: "r2" };
  const first = await credits.reserve(ask);
  assert.ok(first.ok);
  await credits.release({ reservationId: first.reservationId });
  const again = await credits.reserve(ask);
  assert.ok(again.ok);
  await credits.settle({ reservationId: again.reservationId, usage: { inputTokens: 100, outputTokens: 50 } });
  assert.equal((await credits.history("a")).filter((e) => e.kind === "usage").length, 1);
});

test("the statement lists each call once with the balance after it", async () => {
  const { credits } = setup({ freeMonthly: 1_000, freePool: 2_000_000 });
  await credits.balance("a");
  await credits.purchase("a", "s1", 5_460_000, 460_000, "card");
  await credits.charge("a", "g1", { ...costOf("us.anthropic.claude-haiku-4-5-20251001-v1:0", 500, 200) }, { feature: "trin" });
  const lines = statement(await credits.history("a"));
  const b = await credits.balance("a");
  assert.equal(lines[0]!.kind, "usage");
  assert.equal(lines[0]!.freeMicro, 1_000);
  assert.equal(lines[0]!.balanceMicro, b.available);
  assert.deepEqual(lines.map((l) => l.kind), ["usage", "purchase", "grant"]);
});

test("typical costs are priced for the model given", () => assert.ok(typicalCost("trin", "us.anthropic.claude-haiku-4-5-20251001-v1:0") > 0));

test("the owner's addition raises the free pool until it ends", async () => {
  const { credits, store, advance } = setup({ freeMonthly: 250_000, freePool: 100_000 });
  await store.addPool("2026-12", 100_000);
  const ask = { accountId: "a", feature: "f", model: HAIKU, inputTokens: 1000, maxOutputTokens: 500 };
  const refused = await credits.reserve(ask);
  assert.equal(refused.ok ? "" : refused.reason, "global_cap");
  store.additions.set("2026-12", { carried: 0, added: 1_000_000, until: "2026-12-23T00:00:00Z" });
  assert.ok((await credits.reserve(ask)).ok);
  advance(new Date("2026-12-23T00:00:01Z"));
  assert.equal((await credits.reserve(ask)).ok, false);
});

test("paid credit works with the free pool spent, and when the addition can't be read", async () => {
  const { credits, store } = setup({ freeMonthly: 250_000, freePool: 100_000 });
  await store.addPool("2026-12", 100_000);
  store.poolAdded = async () => { throw new Error("unreadable"); };
  await credits.purchase("a", "s1", 5_460_000, 460_000, "card");
  assert.ok((await credits.reserve({ accountId: "a", feature: "f", model: HAIKU, inputTokens: 1000, maxOutputTokens: 500 })).ok);
});

test("the stored addition is read beside the pool", async () => {
  const table = guardedTable();
  const store = new KvCreditStore(table);
  table.rows.set("CPOOL|2026-12#added", { pk: "CPOOL", sk: "2026-12#added", carried: 5, added: 10, until: "2026-12-23T00:00:00Z" });
  assert.equal(await store.poolAdded("2026-12", new Date("2026-12-22T00:00:00Z")), 15);
  assert.equal(await store.poolAdded("2026-12", new Date("2026-12-24T00:00:00Z")), 5);
  assert.equal(await store.poolAdded("2027-01", new Date("2027-01-01T00:00:00Z")), 0);
});

// A ledger over a table whose expired rows stay until `sweep`, as DynamoDB's do
const tabled = (start: string) => {
  let now = new Date(start);
  const rows = new Map<string, any>();
  const table = {
    get: async (pk: string, sk: string) => rows.get(`${pk}|${sk}`),
    put: async (item: any, guard?: any) => { const k = `${item.pk}|${item.sk}`; if (guard?.absent && rows.has(k)) return false; rows.set(k, structuredClone(item)); return true; },
    query: async (pk: string, prefix = "") => [...rows.values()].filter((r) => r.pk === pk && r.sk.startsWith(prefix)),
    byIndex: async (pk: string) => [...rows.values()].filter((r) => r.gsi1pk === pk),
  };
  const store = new KvCreditStore(table, () => now);
  return {
    rows, table, store, credits: new Credits(store, undefined, () => now), advance: (d: string) => { now = new Date(d); },
    sweep: () => { for (const [k, r] of rows) if (r.ttl && r.ttl <= now.getTime() / 1000) rows.delete(k); },
    ids: () => [...rows.values()].filter((r) => r.kind && !(r.ttl <= now.getTime() / 1000)).map((r) => r.id).sort(),
  };
};
const CALL = costOf(HAIKU, 400_000, 200_000);

test("entries end after seven years, and bought credit stays", async () => {
  const l = tabled("2026-12-22T12:00:00Z");
  await l.credits.purchase("a", "s1", 10_000_000, 600_000, "card");
  await l.credits.adjustFee("a", "s1", 600_000, 590_000);
  await l.credits.charge("a", "g1", CALL);
  await l.credits.balance("free-only");
  const paid = (await l.credits.balance("a")).paid;
  assert.ok(paid > 0 && paid < 9_410_000);

  // The month is not yet wholly seven years old
  l.advance("2033-12-31T23:00:00Z");
  assert.equal(await l.credits.retire(), 0);
  l.advance("2034-01-01T00:05:00Z");
  assert.ok((await l.credits.retire()) > 0);
  // The same before and after the table removes the ended rows
  for (const step of [() => {}, l.sweep]) {
    step();
    assert.deepEqual(l.ids().filter((id) => !id.includes("2034") ), ["carry:a:2026-12"]);
    assert.equal((await l.credits.balance("a")).paid, paid);
    const books = report(await l.credits.entriesSince("2026-12"), "2034-01");
    assert.deepEqual([books.held, books.carried, books.margin], [paid, paid, 0]);
    assert.equal(await l.credits.retire(), 0);
  }
  // The history starts from the carried balance and shows no line for it
  const lines = statement(await l.credits.history("a"));
  assert.deepEqual(lines.map((x) => x.kind), ["grant"]);
  assert.equal(lines[0]!.balanceMicro, paid + 750_000);
});

test("a later carry takes in an earlier one, and an account with nothing left keeps nothing", async () => {
  const l = tabled("2026-12-22T12:00:00Z");
  await l.credits.purchase("a", "s1", 5_000_000, 500_000, "card");
  l.advance("2027-02-10T00:00:00Z");
  await l.credits.purchase("a", "s2", 5_000_000, 500_000, "card");
  await l.credits.purchase("b", "s3", 5_000_000, 500_000, "card");
  await l.credits.refund("b", "asked");
  l.advance("2034-01-02T00:00:00Z");
  await l.credits.retire();
  // Two months were missed: the next run catches up
  l.advance("2034-05-02T00:00:00Z");
  await l.credits.retire();
  assert.deepEqual([(await l.credits.balance("a")).paid, (await l.credits.balance("b")).paid], [9_000_000, 0]);
  assert.deepEqual(l.ids().filter((id) => !id.startsWith("grant")), ["carry:a:2027-02"]);
});

test("credit refunded long ago never comes back, even when the runs stopped for years", async () => {
  const l = tabled("2026-12-22T12:00:00Z");
  await l.credits.purchase("a", "s1", 5_000_000, 500_000, "card");
  l.advance("2028-01-10T00:00:00Z");
  await l.credits.refund("a", "asked");
  l.advance("2035-02-02T00:00:00Z");
  await l.credits.retire();
  for (const at of ["2035-02-03T00:00:00Z", "2036-06-01T00:00:00Z"]) {
    l.advance(at);
    l.sweep();
    assert.equal((await l.credits.balance("a")).paid, 0);
  }
  assert.ok(!l.ids().some((id) => id.startsWith("buy") || id.startsWith("carry")));
});

test("a read in pages that overlaps the run never counts a purchase without its refund", async () => {
  const l = tabled("2026-12-22T12:00:00Z");
  await l.credits.purchase("a", "s1", 5_000_000, 500_000, "card");
  await l.credits.refund("a", "asked");
  l.advance("2034-01-02T00:00:00Z");
  // The first page is from before the run, the rest from after it
  const { query } = l.table;
  const before = await query("CREDITS#a", "E#");
  const first = before.filter((r) => r.sk.startsWith("E#buy")).map((r) => ({ ...r }));
  assert.ok(first.length && before.length > first.length);
  await l.credits.retire();
  let reads = 0;
  l.table.query = async (pk, prefix) => {
    const rows = await query(pk, prefix);
    return reads++ ? rows : [...first, ...rows.filter((r) => !r.sk.startsWith("E#buy"))];
  };
  assert.deepEqual((await l.store.forAccount("a")).filter((e) => e.bucket === "paid"), []);
  assert.equal(reads, 3);
});

test("a run stopped after any write leaves the balance right, and the next run finishes", async () => {
  for (const refunded of [false, true]) for (let stop = 1; stop < 12; stop++) {
    const l = tabled("2026-12-22T12:00:00Z");
    await l.credits.purchase("a", "s1", 5_000_000, 500_000, "card");
    await l.credits.charge("a", "g1", CALL);
    await l.credits.purchase("a", "s2", 20_000_000, 900_000, "card");
    if (refunded) await l.credits.refund("a", "asked");
    const paid = (await l.credits.balance("a")).paid;
    l.advance("2034-01-02T00:00:00Z");
    assert.equal(await l.credits.retire({ deadline: 0 }), 0);
    let writes = 0;
    const { append, expire } = l.store;
    const cut = () => { if (++writes >= stop) throw new Error("cut short"); };
    l.store.append = (e) => { cut(); return append.call(l.store, e); };
    l.store.expire = (e, at) => { cut(); return expire.call(l.store, e, at); };
    await l.credits.retire().catch(() => {});
    Object.assign(l.store, { append, expire });
    assert.equal((await l.credits.balance("a")).paid, paid, `stop ${stop}`);
    l.sweep();
    assert.equal((await l.credits.balance("a")).paid, paid, `swept, stop ${stop}`);
    await l.credits.retire();
    l.sweep();
    assert.equal((await l.credits.balance("a")).paid, paid, `finished, stop ${stop}`);
    assert.deepEqual(l.ids().filter((id) => !id.startsWith("grant")), paid ? ["carry:a:2026-12"] : []);
  }
});

test("a long account stops at the deadline and goes on from there", async () => {
  const l = tabled("2026-12-22T12:00:00Z");
  for (let n = 0; n < 60; n++) await l.store.append({ id: `meter:${n}`, sub: "neo", kind: "meter" as never, bucket: "free", micro: 0, at: "2026-12-22T12:00:00.000Z", month: "2026-12" });
  l.advance("2034-01-02T00:00:00Z");
  const { expire } = l.store;
  l.store.expire = async (e, at) => { await new Promise((r) => setTimeout(r, 60)); return expire.call(l.store, e, at); };
  assert.equal(await l.credits.retire({ deadline: Date.now() + 30 }), 25);
  assert.equal(await l.credits.retire(), 35);
});

// packages/credits/src/ledger.ts - Append-only credit ledger: entries in, balances derived, free allowance and global ceiling enforced.

import type { Cost } from "./prices.ts";
import { costOf, worstCase } from "./prices.ts";

// A hold sets money aside for a call in flight and moves no balance; holdEnd closes it
export type Kind = "grant" | "usage" | "purchase" | "refund" | "adjustment" | "hold" | "holdEnd";
// Free credit comes from the monthly allowance and expires with the month; paid credit comes from money received
export type Bucket = "free" | "paid";

export interface Entry {
  // Unique and deterministic per event, so a retried webhook or request appends once
  id: string;
  sub: string;
  kind: Kind;
  bucket: Bucket;
  // Signed: positive adds balance, negative spends it
  micro: number;
  at: string;
  month: string;
  ref?: Record<string, string | number | boolean>;
}

// Money set aside by calls still running, by reservation id. One guarded row per account, so calls that start together
// see each other's holds before any of them runs
export interface Gate {
  holds: Record<string, { held: number; at: string }>;
  version: number;
}

export interface CreditStore {
  // False when an entry with this id already exists
  append(entry: Entry): Promise<boolean>;
  forAccount(sub: string): Promise<Entry[]>;
  forMonth(month: string): Promise<Entry[]>;
  // Free-credit spend across all accounts in a month, against the global ceiling
  pool(month: string): Promise<number>;
  addPool(month: string, micro: number): Promise<void>;
  // What the owner has added to the ceiling this month and is still usable; a store without it adds nothing
  poolAdded?(month: string, now: Date): Promise<number>;
  // The account's open holds; version 0 when it has none yet
  gate(sub: string): Promise<Gate>;
  // False when the holds changed since `version` was read
  setGate(sub: string, holds: Gate["holds"], version: number): Promise<boolean>;
}

export interface Config {
  // Free allowance each account gets every month
  freeMonthly: number;
  // Most free credit all accounts together can spend in a month
  freePool: number;
  // False turns every reserve away with "disabled"
  enabled?: boolean;
  // Where a refused person can add credit
  topUpUrl?: string;
}

export const DEFAULTS: Config = { freeMonthly: 750_000, freePool: 15_000_000, enabled: true, topUpUrl: "" };

// A call that never settled stops holding money after this long
export const HOLD_MS = 10 * 60 * 1000;
// Tries at the account's hold row before a call is turned away; each waits a little longer, at random
const GATE_TRIES = 12;
const pause = (attempt: number) => new Promise((done) => setTimeout(done, Math.random() * Math.min(200, 10 * 2 ** attempt)));

export type Reserved =
  | { ok: true; reservationId: string; heldMicros: number; balanceMicros: number }
  | { ok: false; reason: "insufficient" | "global_cap" | "disabled" | "duplicate"; balanceMicros: number; neededMicros: number; topUpUrl: string };

export const monthOf = (at: Date) => at.toISOString().slice(0, 7);

export interface Balance {
  // Free credit left this month, before the global ceiling
  free: number;
  // What the free pool still allows all accounts together
  poolLeft: number;
  paid: number;
  // What a call can use right now
  available: number;
}

// Sums entries into balances; free counts only the current month
export function balanceOf(entries: readonly Entry[], month: string, poolLeft: number): Balance {
  let free = 0;
  let paid = 0;
  for (const e of entries) {
    if (e.bucket === "paid") paid += e.micro;
    else if (e.month === month) free += e.micro;
  }
  free = Math.max(0, free);
  paid = Math.max(0, paid);
  const usableFree = Math.min(free, Math.max(0, poolLeft));
  return { free, poolLeft: Math.max(0, poolLeft), paid, available: usableFree + paid };
}

// One line of a person's history: a charge, top-up, refund, fee fix, or the month's free allowance
export interface Line {
  id: string;
  kind: "grant" | "usage" | "purchase" | "refund" | "adjustment";
  at: string;
  micro: number;
  // How much of a charge the free allowance covered
  freeMicro: number;
  // What could be used right after it: paid credit plus that month's unspent free allowance
  balanceMicro: number;
  feature?: string;
  charge?: number;
  fee?: number;
}

// Newest first, one line per call even when free and paid credit both covered it, with the balance after each
export function statement(entries: readonly Entry[]): Line[] {
  const money = entries.filter((e) => e.kind !== "hold" && e.kind !== "holdEnd").sort((a, b) => a.at.localeCompare(b.at) || (a.kind === "grant" ? -1 : b.kind === "grant" ? 1 : 0));
  const lines: Line[] = [];
  const free = new Map<string, number>();
  const calls = new Map<string, Line>();
  let paid = 0;
  for (const e of money) {
    if (e.bucket === "paid") paid += e.micro;
    else free.set(e.month, (free.get(e.month) ?? 0) + e.micro);
    const balanceMicro = Math.max(0, paid) + Math.max(0, free.get(monthOf(new Date(e.at))) ?? 0);
    const gen = e.kind === "usage" && e.ref?.gen ? String(e.ref.gen) : undefined;
    const same = gen ? calls.get(gen) : undefined;
    const freeMicro = e.kind === "usage" && e.bucket === "free" ? -e.micro : 0;
    if (same) {
      same.micro += e.micro;
      same.freeMicro += freeMicro;
      same.balanceMicro = balanceMicro;
      continue;
    }
    const line: Line = {
      id: e.id, kind: e.kind as Line["kind"], at: e.at, micro: e.micro, freeMicro, balanceMicro,
      ...(e.ref?.feature ? { feature: String(e.ref.feature) } : {}),
      ...(e.kind === "purchase" ? { charge: Number(e.ref?.charge ?? 0), fee: Number(e.ref?.fee ?? 0) } : {}),
    };
    if (gen) calls.set(gen, line);
    lines.push(line);
  }
  return lines.reverse();
}

export class Credits {
  constructor(private store: CreditStore, private cfg: Config = DEFAULTS, private clock: () => Date = () => new Date()) {}

  // Gives the month's free allowance once; later calls change nothing
  private async ensureGrant(sub: string) {
    const at = this.clock();
    const month = monthOf(at);
    await this.store.append({ id: `grant:${sub}:${month}`, sub, kind: "grant", bucket: "free", micro: this.cfg.freeMonthly, at: at.toISOString(), month });
  }

  async balance(sub: string): Promise<Balance> {
    await this.ensureGrant(sub);
    const now = this.clock();
    const month = monthOf(now);
    // An addition that can't be read is not worth failing a call over: the usual ceiling applies, and paid credit is untouched
    const added = this.store.poolAdded?.(month, now).catch(() => 0) ?? 0;
    const [entries, used, more] = await Promise.all([this.store.forAccount(sub), this.store.pool(month), added]);
    return balanceOf(entries, month, this.cfg.freePool + more - used);
  }

  // Every entry from a month on, for reports; money totals need all of them, so this walks the month index
  async entriesSince(firstMonth: string, until: Date = this.clock()): Promise<Entry[]> {
    const out: Entry[] = [];
    let [y, m] = firstMonth.split("-").map(Number) as [number, number];
    while (`${y}-${String(m).padStart(2, "0")}` <= monthOf(until)) {
      out.push(...(await this.store.forMonth(`${y}-${String(m).padStart(2, "0")}`)));
      if (++m > 12) { m = 1; y++; }
    }
    return out;
  }

  async history(sub: string): Promise<Entry[]> {
    return (await this.store.forAccount(sub)).sort((a, b) => b.at.localeCompare(a.at));
  }

  // Whether the worst case of a call fits the balance
  async canAfford(sub: string, model: string, inputChars: number, maxTokens: number) {
    const need = worstCase(model, inputChars, maxTokens).total;
    const b = await this.balance(sub);
    return { ok: b.available >= need, need, balance: b };
  }

  // Money set aside for calls still running: the gate's holds, and any an earlier version wrote only to the ledger
  private openHolds(entries: readonly Entry[], gate: Gate, now: number) {
    const ended = new Set(entries.filter((e) => e.kind === "holdEnd").map((e) => String(e.ref?.hold)));
    const open: Gate["holds"] = {};
    for (const [id, h] of Object.entries(gate.holds)) if (Date.parse(h.at) + HOLD_MS > now) open[id] = h;
    let micros = Object.values(open).reduce((sum, h) => sum + h.held, 0);
    for (const e of entries) {
      if (e.kind !== "hold" || ended.has(e.id) || open[e.id.slice("hold:".length)] || Date.parse(e.at) + HOLD_MS <= now) continue;
      micros += Number(e.ref?.held ?? 0);
    }
    return { open, micros };
  }

  // Sets aside the worst case of a call before it runs; nothing is set aside when it is refused
  async reserve(input: { accountId: string; feature: string; model: string; inputTokens: number; maxOutputTokens: number; requestId?: string }): Promise<Reserved> {
    const sub = input.accountId;
    const topUpUrl = this.cfg.topUpUrl ?? "";
    const held = costOf(input.model, input.inputTokens, input.maxOutputTokens).total;
    if (this.cfg.enabled === false) return { ok: false, reason: "disabled", balanceMicros: 0, neededMicros: held, topUpUrl };
    // A caller's own request id makes a retry the same reservation, so it is refused while running or once charged
    const request = input.requestId ?? globalThis.crypto.randomUUID();
    if (!/^[\w-]{1,64}$/.test(request)) throw new Error("Bad request id");
    const reservationId = `${request}~${sub}`;
    const at = this.clock();
    let available = 0;
    for (let attempt = 0; ; attempt++) {
      // The gate is read before the ledger: a hold is dropped only after its charge is written, so a call that has just
      // ended is counted once as a hold or once as a charge, never as neither
      const gate = await this.store.gate(sub);
      const b = await this.balance(sub);
      const entries = await this.store.forAccount(sub);
      const holds = this.openHolds(entries, gate, at.getTime());
      if (holds.open[reservationId] || entries.some((e) => e.id.startsWith(`use:${reservationId}:`))) {
        return { ok: false, reason: "duplicate", balanceMicros: Math.max(0, b.available - holds.micros), neededMicros: held, topUpUrl };
      }
      available = Math.max(0, b.available - holds.micros);
      if (available < held) {
        // Free credit remains but the shared pool is spent, and nothing is paid: the ceiling, not this account, is the limit
        const capped = b.paid === 0 && b.free > 0 && b.poolLeft < held;
        return { ok: false, reason: capped ? "global_cap" : "insufficient", balanceMicros: available, neededMicros: held, topUpUrl };
      }
      if (await this.store.setGate(sub, { ...holds.open, [reservationId]: { held, at: at.toISOString() } }, gate.version)) break;
      if (attempt + 1 >= GATE_TRIES) throw new Error("Too many calls at once on this account");
      await pause(attempt);
    }
    await this.store.append({ id: `hold:${reservationId}`, sub, kind: "hold", bucket: "paid", micro: 0, at: at.toISOString(), month: monthOf(at), ref: { held, feature: input.feature, model: input.model } });
    return { ok: true, reservationId, heldMicros: held, balanceMicros: available - held };
  }

  private async holdOf(reservationId: string) {
    const sub = reservationId.slice(reservationId.indexOf("~") + 1);
    const hold = (await this.store.forAccount(sub)).find((e) => e.id === `hold:${reservationId}`);
    return { sub, hold };
  }

  // Charges what the call really used and closes the hold
  async settle(input: { reservationId: string; usage: { inputTokens: number; outputTokens: number; cacheReadTokens?: number; cacheWriteTokens?: number; embedTokens?: number } }) {
    const { sub, hold } = await this.holdOf(input.reservationId);
    if (!hold) throw new Error("Unknown reservation");
    const u = input.usage;
    const cost = costOf(String(hold.ref?.model), u.inputTokens, u.outputTokens, u.cacheReadTokens ?? 0, u.cacheWriteTokens ?? 0, u.embedTokens ?? 0);
    await this.charge(sub, input.reservationId, cost, { feature: String(hold.ref?.feature) });
    await this.endHold(sub, input.reservationId);
    const b = await this.balance(sub);
    return { chargedMicros: cost.total, balanceMicros: b.available, priceVersion: cost.priceVersion };
  }

  // Gives the hold back when the call failed or its result was thrown away
  async release(input: { reservationId: string }) {
    const { sub, hold } = await this.holdOf(input.reservationId);
    if (hold) await this.endHold(sub, input.reservationId);
  }

  private async endHold(sub: string, reservationId: string) {
    const at = this.clock();
    // A hold left behind when every try loses expires on its own
    for (let attempt = 0; attempt < GATE_TRIES; attempt++) {
      const gate = await this.store.gate(sub);
      if (!gate.holds[reservationId]) break;
      const { [reservationId]: _ended, ...rest } = gate.holds;
      if (await this.store.setGate(sub, rest, gate.version)) break;
      await pause(attempt);
    }
    await this.store.append({ id: `holdEnd:${reservationId}`, sub, kind: "holdEnd", bucket: "paid", micro: 0, at: at.toISOString(), month: monthOf(at), ref: { hold: `hold:${reservationId}` } });
  }

  // Records what a finished call cost, free credit first; the same generation id never charges twice
  async charge(sub: string, generationId: string, cost: Cost, ref: Record<string, string | number | boolean> = {}) {
    const at = this.clock();
    const month = monthOf(at);
    const b = await this.balance(sub);
    const free = Math.min(cost.total, Math.min(b.free, b.poolLeft));
    const paid = cost.total - free;
    const base = { sub, kind: "usage" as const, at: at.toISOString(), month };
    const detail = { ...ref, gen: generationId, model: cost.model, inputTokens: cost.inputTokens, outputTokens: cost.outputTokens, cacheReadTokens: cost.cacheReadTokens ?? 0, cacheWriteTokens: cost.cacheWriteTokens ?? 0, embedTokens: cost.embedTokens ?? 0, bedrock: cost.bedrock, infra: cost.infra, priceVersion: cost.priceVersion };
    if (free > 0 && (await this.store.append({ ...base, id: `use:${generationId}:free`, bucket: "free", micro: -free, ref: detail }))) {
      await this.store.addPool(month, free);
    }
    if (paid > 0) await this.store.append({ ...base, id: `use:${generationId}:paid`, bucket: "paid", micro: -paid, ref: detail });
    return { free, paid };
  }

  // Adds money received; `charge` is what the person paid, `fee` what Stripe kept, and the rest becomes balance
  async purchase(sub: string, sessionId: string, charge: number, fee: number, method: string) {
    const at = this.clock();
    return this.store.append({
      id: `buy:${sessionId}`, sub, kind: "purchase", bucket: "paid", micro: charge - fee, at: at.toISOString(), month: monthOf(at),
      ref: { sessionId, charge, fee, method },
    });
  }

  // Fixes the gap between the fee Stripe quoted and the fee it kept, so margin stays zero
  async adjustFee(sub: string, sessionId: string, expectedFee: number, actualFee: number) {
    if (expectedFee === actualFee) return false;
    const at = this.clock();
    return this.store.append({
      id: `fee:${sessionId}`, sub, kind: "adjustment", bucket: "paid", micro: expectedFee - actualFee, at: at.toISOString(), month: monthOf(at),
      ref: { sessionId, expectedFee, actualFee },
    });
  }

  // Returns the unused paid balance as cash; the card fee Stripe kept on it is not recoverable and was never counted as balance
  async refund(sub: string, reason: string) {
    const b = await this.balance(sub);
    if (b.paid <= 0) return 0;
    const at = this.clock();
    const ok = await this.store.append({
      id: `refund:${sub}:${at.getTime()}`, sub, kind: "refund", bucket: "paid", micro: -b.paid, at: at.toISOString(), month: monthOf(at), ref: { reason, cash: b.paid },
    });
    return ok ? b.paid : 0;
  }
}

export interface Report {
  month: string;
  // Money in, before Stripe
  collected: number;
  stripeFees: number;
  // Cost of calls paid from purchased credit, and of calls the free allowance covered
  paidCost: number;
  freeCost: number;
  // Paid balance people still hold, and cash returned to them
  held: number;
  refunded: number;
  // collected - fees - paidCost - held - refunded; zero when nothing is kept
  margin: number;
  calls: number;
}

// All-time totals for money; the free cost is for the given month only
export function report(entries: readonly Entry[], month: string): Report {
  let collected = 0, fees = 0, paidCost = 0, freeCost = 0, held = 0, refunded = 0;
  const gens = new Set<string>();
  const byAccount = new Map<string, number>();
  for (const e of entries) {
    if (e.bucket === "paid") byAccount.set(e.sub, (byAccount.get(e.sub) ?? 0) + e.micro);
    if (e.kind === "purchase") { collected += Number(e.ref?.charge ?? 0); fees += Number(e.ref?.fee ?? 0); }
    else if (e.kind === "adjustment") fees += Number(e.ref?.actualFee ?? 0) - Number(e.ref?.expectedFee ?? 0);
    else if (e.kind === "usage" && e.bucket === "paid") { paidCost -= e.micro; }
    else if (e.kind === "usage" && e.bucket === "free" && e.month === month) { freeCost -= e.micro; }
    else if (e.kind === "refund") refunded += Number(e.ref?.cash ?? 0);
    if (e.kind === "usage" && e.month === month && e.ref?.gen) gens.add(String(e.ref.gen));
  }
  for (const v of byAccount.values()) held += Math.max(0, v);
  return { month, collected, stripeFees: fees, paidCost, freeCost, held, refunded, margin: collected - fees - paidCost - held - refunded, calls: gens.size };
}

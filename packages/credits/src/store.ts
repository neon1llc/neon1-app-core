// packages/credits/src/store.ts - Credit stores: in memory for tests and local runs, and over a one-table DynamoDB wrapper.

import type { CreditStore, Entry, Gate } from "./ledger.ts";

// The owner's addition to a month's free pool, written by the spending meter (neon1-aws-core dev-guard/lambda/meter.mjs):
// what earlier additions used, and the current one until it ends
export interface PoolAddition {
  carried: number;
  added: number;
  until: string | null;
}

export const usableAddition = (a: PoolAddition | undefined, now: Date) =>
  a ? Number(a.carried ?? 0) + (a.until && Date.parse(a.until) > now.getTime() ? Number(a.added ?? 0) : 0) : 0;

export class MemoryCreditStore implements CreditStore {
  entries = new Map<string, Entry>();
  pools = new Map<string, number>();
  additions = new Map<string, PoolAddition>();

  async poolAdded(month: string, now: Date) {
    return usableAddition(this.additions.get(month), now);
  }

  async append(entry: Entry) {
    if (this.entries.has(entry.id)) return false;
    this.entries.set(entry.id, structuredClone(entry));
    return true;
  }

  async expire(entry: Entry, _at: Date) {
    this.entries.delete(entry.id);
  }

  async forAccount(sub: string) {
    return [...this.entries.values()].filter((e) => e.sub === sub).map((e) => structuredClone(e));
  }

  async forMonth(month: string) {
    return [...this.entries.values()].filter((e) => e.month === month).map((e) => structuredClone(e));
  }

  async pool(month: string) {
    return this.pools.get(month) ?? 0;
  }

  async addPool(month: string, micro: number) {
    this.pools.set(month, (this.pools.get(month) ?? 0) + micro);
  }

  gates = new Map<string, Gate>();
  async gate(sub: string) {
    return structuredClone(this.gates.get(sub) ?? { holds: {}, version: 0 });
  }

  async setGate(sub: string, holds: Gate["holds"], version: number) {
    if ((this.gates.get(sub)?.version ?? 0) !== version) return false;
    this.gates.set(sub, structuredClone({ holds, version: version + 1 }));
    return true;
  }
}

// The slice of a pk/sk table with one index that the ledger needs; bright's and admin's tables both fit it
export interface KvTable {
  get(pk: string, sk: string): Promise<Record<string, unknown> | undefined>;
  put(item: any, guard?: { absent: true } | { version: number }): Promise<boolean>;
  query(pk: string, prefix?: string): Promise<Record<string, unknown>[]>;
  byIndex(gsi1pk: string, prefix?: string): Promise<Record<string, unknown>[]>;
}

const strip = ({ pk: _a, sk: _b, gsi1pk: _c, gsi1sk: _d, version: _e, ttl: _f, ...entry }: Record<string, unknown>) => entry as unknown as Entry;

const rowOf = (entry: Entry) => ({
  pk: `CREDITS#${entry.sub}`, sk: `E#${entry.id}`, gsi1pk: `CMONTH#${entry.month}`, gsi1sk: `${entry.at}#${entry.id}`, ...entry,
});

export class KvCreditStore implements CreditStore {
  constructor(private table: KvTable, private clock: () => Date = () => new Date()) {}

  async append(entry: Entry) {
    return this.table.put(rowOf(entry), { absent: true });
  }

  // The same row with the table's expiry (`ttl`, epoch seconds) set, so an app needs no permission to delete. The time is
  // always recent: DynamoDB leaves a row alone when its expiry is more than five years past
  async expire(entry: Entry, at: Date) {
    await this.table.put({ ...rowOf(entry), ttl: Math.floor(at.getTime() / 1000) });
  }

  // The table removes an expired row up to a few days late; it is never read in between
  private over = (r: Record<string, unknown>) => typeof r.ttl === "number" && r.ttl <= this.clock().getTime() / 1000;

  private kept(rows: Record<string, unknown>[]) {
    return rows.filter((r) => !this.over(r)).map(strip);
  }

  // A long account is read in pages, and entries can end between two of them: a purchase seen without its refund. The
  // carry is always written first, so once a read shows no newly ended row, it holds either the entries or their carry
  async forAccount(sub: string) {
    const seen = new Set<unknown>();
    for (;;) {
      const rows = await this.table.query(`CREDITS#${sub}`, "E#");
      const ended = rows.filter(this.over).filter((r) => !seen.has(r.sk));
      if (!ended.length) return rows.filter((r) => !seen.has(r.sk)).map(strip);
      for (const r of ended) seen.add(r.sk);
    }
  }

  async forMonth(month: string) {
    return this.kept(await this.table.byIndex(`CMONTH#${month}`));
  }

  async pool(month: string) {
    const row = await this.table.get("CPOOL", month);
    return Number(row?.micro ?? 0);
  }

  async poolAdded(month: string, now: Date) {
    return usableAddition((await this.table.get("CPOOL", `${month}#added`)) as unknown as PoolAddition | undefined, now);
  }

  // Read-modify-write under a version guard; a lost race retries, so concurrent spends are all counted
  async addPool(month: string, micro: number) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const row = await this.table.get("CPOOL", month);
      const version = Number(row?.version ?? 0);
      const ok = await this.table.put({ pk: "CPOOL", sk: month, micro: Number(row?.micro ?? 0) + micro, version: version + 1 }, row ? { version } : { absent: true });
      if (ok) return;
    }
    throw new Error("Could not record free-credit spend");
  }

  async gate(sub: string): Promise<Gate> {
    const row = await this.table.get(`CREDITS#${sub}`, "GATE");
    return { holds: (row?.holds ?? {}) as Gate["holds"], version: Number(row?.version ?? 0) };
  }

  async setGate(sub: string, holds: Gate["holds"], version: number) {
    return this.table.put({ pk: `CREDITS#${sub}`, sk: "GATE", holds, version: version + 1 }, version ? { version } : { absent: true });
  }
}

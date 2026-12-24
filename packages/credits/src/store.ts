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

const strip = ({ pk: _a, sk: _b, gsi1pk: _c, gsi1sk: _d, version: _e, ...entry }: Record<string, unknown>) => entry as unknown as Entry;

export class KvCreditStore implements CreditStore {
  constructor(private table: KvTable) {}

  async append(entry: Entry) {
    return this.table.put(
      { pk: `CREDITS#${entry.sub}`, sk: `E#${entry.id}`, gsi1pk: `CMONTH#${entry.month}`, gsi1sk: `${entry.at}#${entry.id}`, ...entry },
      { absent: true },
    );
  }

  async forAccount(sub: string) {
    return (await this.table.query(`CREDITS#${sub}`, "E#")).map(strip);
  }

  async forMonth(month: string) {
    return (await this.table.byIndex(`CMONTH#${month}`)).map(strip);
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

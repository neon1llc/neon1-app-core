// packages/signup-guard/src/index.d.ts - Types for index.js.

export type Refusal = "blocked" | "temporary" | "malicious" | "forwarding";
export interface GuardStore {
  get(pk: string, sk: string): Promise<any>;
  put(item: any): Promise<void>;
  remove(pk: string, sk: string): Promise<void>;
  query(pk: string): Promise<any[]>;
}
export declare const SECURITY_EMAIL: string;
export declare const APPEAL_NOT_SAVED: string;
export declare const MESSAGES: Record<Refusal, string>;
export declare const FORWARDERS: string[];
export declare const NEVER: string[];
export declare const SOURCES: Record<"temporary" | "malicious", string[]>;
export declare function cleanDomain(value: unknown): string | undefined;
export declare function normalizeEmail(value: unknown): string;
export declare class Guard {
  constructor(db: GuardStore, options?: { fallback?: (kind: "temporary" | "malicious") => Promise<Iterable<string>> | Iterable<string>; now?: () => Date });
  check(email: string): Promise<Refusal | undefined>;
  settings(): Promise<{ blockForwarding: boolean }>;
  refresh(fetchImpl?: typeof fetch, options?: { allowGrowth?: boolean }): Promise<Record<string, { count: number; error?: string }>>;
  block(email: string, by: string, why?: string): Promise<string>;
  unblock(email: string, by: string, why?: string): Promise<void>;
  allow(email: string, by: string, why?: string): Promise<string>;
  removeAllow(email: string, by: string, why?: string): Promise<void>;
  setDomain(domain: string, kind: "temporary" | "malicious" | "allow", by: string, why?: string): Promise<string>;
  removeDomain(domain: string, by: string, why?: string): Promise<void>;
  setBlockForwarding(on: boolean, by: string): Promise<void>;
  overview(): Promise<any>;
  appeal(request: { name: string; email: string; note?: string }, product: string): Promise<boolean>;
  closeAppeal(id: string, status: "allowed" | "declined", by: string): Promise<void>;
}
export declare function dynamoStore(doc: { send(command: any): Promise<any> }, tableName: string, commands: Record<"GetCommand" | "PutCommand" | "DeleteCommand" | "QueryCommand", new (input: any) => any>): GuardStore;
export declare function memoryStore(): GuardStore;

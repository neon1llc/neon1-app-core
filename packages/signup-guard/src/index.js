// packages/signup-guard/src/index.js - Which email addresses may not sign up, in one place for 1NEON, bright, and admin.
// The table holds neon1's blocked addresses, its own domain entries, the refreshed public lists, and review requests.
// Plain JavaScript so admin's unbundled Lambda can import it too.


export const SECURITY_EMAIL = "security@neon1.tech";

// What a refused person reads. `kind` is what check() returns
export const MESSAGES = {
  blocked: "This email address has been blocked.",
  temporary: "This looks like a temporary email address, which can't be used here.",
  malicious: "This email's domain is flagged as malicious.",
  forwarding: "Forwarding addresses can't be used here.",
};

// What a person reads when appeal() kept nothing. One wording for every reason, so it says no more about an address than
// the sign-up form does
export const APPEAL_NOT_SAVED = `Your request wasn't saved. Check that the email is the one that was refused, or write to ${SECURITY_EMAIL}.`;

// Mail that forwards to a real inbox: privacy tools, allowed unless the owner switches forwarding off
export const FORWARDERS = [
  "privaterelay.appleid.com", "duck.com", "mozmail.com", "simplelogin.com", "simplelogin.co", "simplelogin.fr",
  "aleeas.com", "slmails.com", "slmail.me", "silomails.com", "passmail.net", "passmail.com", "passinbox.com", "passfwd.com",
  "addy.io", "anonaddy.com", "anonaddy.me", "8shield.net",
];

// Mailbox providers a public list must never take down, whatever it says
export const NEVER = [
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "yahoo.com", "ymail.com", "aol.com",
  "icloud.com", "me.com", "mac.com", "proton.me", "protonmail.com", "pm.me", "zoho.com", "fastmail.com", "hey.com",
  "gmx.com", "gmx.net", "mail.com", "comcast.net", "verizon.net", "att.net", "sbcglobal.net", "neon1.tech",
];

// The public lists the refresh reads. CC0, MIT, BSD-3-Clause, and MIT
export const SOURCES = {
  temporary: [
    "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf",
    "https://disposable.github.io/disposable-email-domains/domains.txt",
    "https://raw.githubusercontent.com/7c/fakefilter/main/txt/data.txt",
  ],
  malicious: [
    "https://raw.githubusercontent.com/phishdestroy/destroylist/main/rootlist/formats/primary_active/domains.txt",
  ],
};

// Which endings are a registry's ("co.uk"), not anyone's domain: the ICANN half of the Public Suffix List
// (MPL-2.0). Its private half (free subdomain hosts) stays listable, since the throwaway lists mean it
export const SUFFIXES = "https://publicsuffix.org/list/public_suffix_list.dat";
const SECOND = new Set(["ac", "co", "com", "edu", "gob", "gov", "ne", "net", "or", "org"]);
// The same without the list, for the bundled copy and anything stored before the refresh filtered it
const registryShaped = (domain) => {
  const labels = domain.split(".");
  return labels.length === 2 && labels[1].length === 2 && SECOND.has(labels[0]);
};
// A list that grows by more than this in one day is held for a person to look at
const GROWTH = 1.2;

function registrySuffixes(text) {
  const icann = text.split("===END ICANN DOMAINS===")[0];
  const rules = new Set();
  for (const line of icann.split("\n")) {
    const rule = line.trim();
    if (!rule || rule.startsWith("//")) continue;
    // Unicode rules are compared in the ASCII form domains are stored in
    const wild = rule.startsWith("*.");
    rules.add((wild ? "*." : "") + new URL(`http://${wild ? rule.slice(2) : rule}`).hostname);
  }
  // A short, cut, or garbled file would let suffixes through
  if (!text.includes("===END ICANN DOMAINS===") || rules.size < 1000 || !rules.has("co.uk")) throw new Error("no public suffix list");
  return (domain) => rules.has(domain) || rules.has(`*.${domain.slice(domain.indexOf(".") + 1)}`);
}

const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/;

/** A domain as stored: lower case, no leading "@" or trailing dot, undefined if it isn't one */
export function cleanDomain(value) {
  const d = String(value ?? "").trim().toLowerCase().replace(/^.*@/, "").replace(/\.$/, "");
  return DOMAIN.test(d) ? d : undefined;
}

/** One spelling for an address, so case, "+tags", and Gmail's dots don't make a new one */
export function normalizeEmail(value) {
  const email = String(value ?? "").trim().toLowerCase().replace(/\.$/, "");
  const at = email.lastIndexOf("@");
  if (at < 1) return "";
  // With nothing before the "+", the whole name is the address: dropping it would leave nothing to check
  let local = email.slice(0, at).split("+")[0] || email.slice(0, at);
  let domain = email.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replaceAll(".", "");
  return local && domain ? `${local}@${domain}` : "";
}

// A domain and each parent of it: mail.example.co.uk, example.co.uk, co.uk
const parents = (domain) => domain.split(".").map((_, i, all) => all.slice(i).join(".")).slice(0, -1);

// DynamoDB's largest item is 400 KB
const CHUNK = 350_000;
// How long a warm function trusts what it read
const LIST_MS = 60 * 60 * 1000;

// Web streams rather than node:zlib, so an app that only reads MESSAGES still bundles for a browser
const through = (parts, transform) => new Blob(parts).stream().pipeThrough(transform);

/** The table: `db` is { get(pk, sk), put(item), remove(pk, sk), query(pk) } */
export class Guard {
  constructor(db, { fallback, now = () => new Date() } = {}) {
    this.db = db;
    this.fallback = fallback;
    this.now = now;
    this.lists = new Map();
  }

  /** undefined when the address may sign up, else "blocked", "temporary", "malicious", or "forwarding".
   * A table that can't be read never locks everyone out: the bundled list still answers */
  async check(email) {
    const address = normalizeEmail(email);
    if (!address) return undefined;
    const domains = parents(address.slice(address.lastIndexOf("@") + 1));
    try {
      if (await this.db.get("BLOCK", address)) return "blocked";
      if (await this.db.get("ALLOW", address)) return undefined;
      const own = (await Promise.all(domains.map((d) => this.db.get("DOMAIN", d)))).find(Boolean);
      if (own) return own.kind === "allow" ? undefined : own.kind;
      if (domains.some((d) => NEVER.includes(d))) return undefined;
      if (domains.some((d) => FORWARDERS.includes(d))) return (await this.settings()).blockForwarding ? "forwarding" : undefined;
    } catch (error) {
      console.error(JSON.stringify({ level: "error", message: "signup guard unreadable", error: error?.name ?? "Error" }));
      if (domains.some((d) => NEVER.includes(d) || FORWARDERS.includes(d))) return undefined;
    }
    for (const kind of ["malicious", "temporary"]) {
      const set = await this.list(kind);
      if (domains.some((d) => !registryShaped(d) && set.has(d))) return kind;
    }
    return undefined;
  }

  // The refreshed list, else the last one this function read, else the one bundled with the app
  async list(kind) {
    const held = this.lists.get(kind);
    if (held && this.now() - held.at < LIST_MS) return held.set;
    let set;
    try {
      const meta = await this.db.get("LIST", kind);
      if (meta) {
        const chunks = await Promise.all(Array.from({ length: meta.chunks }, (_, i) => this.db.get(`LIST#${kind}#${meta.version}`, String(i))));
        if (chunks.every(Boolean)) set = new Set((await new Response(through(chunks.map((c) => c.data), new DecompressionStream("gzip"))).text()).split("\n"));
      }
    } catch (error) {
      console.error(JSON.stringify({ level: "error", message: "signup guard list unreadable", kind, error: error?.name ?? "Error" }));
    }
    set ??= held?.set ?? new Set(await this.fallback?.(kind) ?? []);
    this.lists.set(kind, { set, at: this.now().getTime() });
    return set;
  }

  async settings() {
    return { blockForwarding: false, ...(await this.db.get("SETTINGS", "MAIN")) };
  }

  /** Fetch the public lists and store them. A source that fails, or a result under 80% or over 120% of the
   * last one, keeps the last copy. `allowGrowth` accepts a larger list once a person has looked */
  async refresh(fetchImpl = fetch, { allowGrowth = false } = {}) {
    const results = {};
    const text = async (url) => {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
      return res.text();
    };
    let suffix, unfiltered;
    try {
      suffix = registrySuffixes(await text(SUFFIXES));
    } catch (error) {
      unfiltered = error;
    }
    for (const [kind, urls] of Object.entries(SOURCES)) {
      const before = await this.db.get("LIST", kind);
      try {
        // Without the suffix list, nothing new is taken in
        if (unfiltered) throw unfiltered;
        const texts = await Promise.all(urls.map(text));
        const found = new Set();
        for (const line of texts.join("\n").split("\n")) {
          const d = line.startsWith("#") ? undefined : cleanDomain(line);
          if (d && !NEVER.includes(d) && !FORWARDERS.includes(d) && !suffix(d)) found.add(d);
        }
        if (!found.size || (before && found.size < before.count * 0.8)) throw new Error(`only ${found.size} domains`);
        if (before && !allowGrowth && found.size > before.count * GROWTH) throw new Error(`grew to ${found.size} domains, held for review`);
        const packed = new Uint8Array(await new Response(through([[...found].sort().join("\n")], new CompressionStream("gzip"))).arrayBuffer());
        const version = this.now().toISOString();
        const chunks = Math.ceil(packed.length / CHUNK);
        for (let i = 0; i < chunks; i++) await this.db.put({ pk: `LIST#${kind}#${version}`, sk: String(i), data: packed.subarray(i * CHUNK, (i + 1) * CHUNK) });
        await this.db.put({ pk: "LIST", sk: kind, version, chunks, count: found.size, at: version, error: null });
        if (before) for (let i = 0; i < before.chunks; i++) await this.db.remove(`LIST#${kind}#${before.version}`, String(i));
        results[kind] = { count: found.size };
      } catch (error) {
        const message = String(error?.message ?? "failed").slice(0, 200);
        // The daily run's answer goes nowhere, so the log is where an alarm can see it
        console.error(JSON.stringify({ level: "error", message: "signup guard list not refreshed", kind, why: message }));
        if (before) await this.db.put({ ...before, error: message });
        results[kind] = { count: before?.count ?? 0, error: message };
      }
    }
    return results;
  }

  // --- The owner's lists -------------------------------------------------

  // When a row the policy keeps for a year goes: the table's own expiry removes it
  yearOn() {
    return Math.floor(this.now() / 1000) + 365 * 24 * 3600;
  }

  async log(action, subject, by, why) {
    const at = this.now().toISOString();
    await this.db.put({ pk: "LOG", sk: `${at}#${Math.random().toString(36).slice(2, 8)}`, action, subject, by, why: why ?? "", at, ttl: this.yearOn() });
  }

  async block(email, by, why = "") {
    const address = normalizeEmail(email);
    if (!address) throw new Error("not an email address");
    await this.db.put({ pk: "BLOCK", sk: address, email: address, by, why, at: this.now().toISOString() });
    await this.db.remove("ALLOW", address);
    await this.log("block", address, by, why);
    return address;
  }

  async unblock(email, by, why = "") {
    const address = normalizeEmail(email);
    await this.db.remove("BLOCK", address);
    await this.log("unblock", address, by, why);
  }

  /** Let one address in for a year, whatever its domain is listed as; everyone else at that domain is still refused */
  async allow(email, by, why = "") {
    const address = normalizeEmail(email);
    if (!address) throw new Error("not an email address");
    await this.db.put({ pk: "ALLOW", sk: address, email: address, by, why, at: this.now().toISOString(), ttl: this.yearOn() });
    await this.db.remove("BLOCK", address);
    await this.log("allow", address, by, why);
    return address;
  }

  async removeAllow(email, by, why = "") {
    const address = normalizeEmail(email);
    await this.db.remove("ALLOW", address);
    await this.log("remove allow", address, by, why);
  }

  async setDomain(domain, kind, by, why = "") {
    const d = cleanDomain(domain);
    if (!d || !["temporary", "malicious", "allow"].includes(kind)) throw new Error("not a domain");
    await this.db.put({ pk: "DOMAIN", sk: d, domain: d, kind, by, why, at: this.now().toISOString() });
    await this.log(kind === "allow" ? "allow domain" : `flag domain ${kind}`, d, by, why);
    return d;
  }

  async removeDomain(domain, by, why = "") {
    const d = cleanDomain(domain);
    if (!d) throw new Error("not a domain");
    await this.db.remove("DOMAIN", d);
    await this.log("remove domain", d, by, why);
  }

  async setBlockForwarding(on, by) {
    await this.db.put({ pk: "SETTINGS", sk: "MAIN", blockForwarding: Boolean(on) });
    await this.log(on ? "block forwarding addresses" : "allow forwarding addresses", "forwarding", by);
  }

  async overview() {
    const [blocked, allowed, domains, appeals, log, temporary, malicious, settings] = await Promise.all([
      this.db.query("BLOCK"), this.db.query("ALLOW"), this.db.query("DOMAIN"), this.db.query("APPEAL"), this.db.query("LOG"),
      this.db.get("LIST", "temporary"), this.db.get("LIST", "malicious"), this.settings(),
    ]);
    const meta = (m) => (m ? { count: m.count, at: m.at, error: m.error ?? null } : null);
    const plain = ({ pk: _p, sk: _s, ttl: _t, ...rest }) => rest;
    const newest = (rows) => rows.map((r) => ({ id: r.sk, ...plain(r) })).sort((a, b) => b.at.localeCompare(a.at));
    return {
      blocked: newest(blocked), allowed: newest(allowed), domains: newest(domains), appeals: newest(appeals), log: newest(log).slice(0, 100),
      lists: { temporary: meta(temporary), malicious: meta(malicious) }, blockForwarding: Boolean(settings.blockForwarding),
    };
  }

  // --- Review requests ---------------------------------------------------

  /** Keep a refused person's request for a year. Only for an address that is actually refused, a few per address a day.
   * Returns false when there is nothing to keep */
  async appeal({ name, email, note = "" }, product) {
    const address = normalizeEmail(email);
    const kind = await this.check(address);
    if (!kind) return false;
    const day = this.now().toISOString().slice(0, 10);
    const mine = (await this.db.query("APPEAL")).filter((a) => a.at.startsWith(day));
    if (mine.length >= 50 || mine.filter((a) => a.email === address).length >= 2) return false;
    const at = this.now().toISOString();
    await this.db.put({
      pk: "APPEAL", sk: `${at}#${Math.random().toString(36).slice(2, 8)}`, at, email: address, kind, product, status: "open",
      name: String(name).trim().slice(0, 80), note: String(note).trim().slice(0, 500), ttl: this.yearOn(),
    });
    return true;
  }

  async closeAppeal(id, status, by) {
    const row = await this.db.get("APPEAL", id);
    if (!row || !["allowed", "declined"].includes(status)) throw new Error("no such request");
    // Allowing covers the person who asked, never the rest of a flagged domain
    if (status === "allowed") await this.allow(row.email, by, "review request allowed");
    await this.db.put({ ...row, status, closedBy: by, closedAt: this.now().toISOString() });
  }
}

/** The DynamoDB table behind a Guard, from a lib-dynamodb document client and its command classes */
export function dynamoStore(doc, TableName, { GetCommand, PutCommand, DeleteCommand, QueryCommand }) {
  return {
    async get(pk, sk) {
      return (await doc.send(new GetCommand({ TableName, Key: { pk, sk } }))).Item;
    },
    async put(item) {
      await doc.send(new PutCommand({ TableName, Item: item }));
    },
    async remove(pk, sk) {
      await doc.send(new DeleteCommand({ TableName, Key: { pk, sk } }));
    },
    async query(pk) {
      const rows = [];
      let start;
      do {
        const page = await doc.send(new QueryCommand({ TableName, KeyConditionExpression: "pk = :pk", ExpressionAttributeValues: { ":pk": pk }, ExclusiveStartKey: start }));
        rows.push(...(page.Items ?? []));
        start = page.LastEvaluatedKey;
      } while (start);
      return rows;
    },
  };
}

/** The same in memory, for tests and local runs */
export function memoryStore() {
  const rows = new Map();
  const key = (pk, sk) => `${pk}\u0000${sk}`;
  return {
    async get(pk, sk) { return structuredClone(rows.get(key(pk, sk))); },
    async put(item) { rows.set(key(item.pk, item.sk), structuredClone(item)); },
    async remove(pk, sk) { rows.delete(key(pk, sk)); },
    async query(pk) { return [...rows.values()].filter((r) => r.pk === pk).map((r) => structuredClone(r)); },
  };
}

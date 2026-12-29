// packages/ui/src/privacy-state.js - Which saved copy of the sessions and preferences choice counts: the newer, or an off from either.

const KEEP = /^(on|s|p|sp)(?:\.(\d+))?$/;

function parseKeeps(value) {
  const match = KEEP.exec(value || "");
  return match ? { value: match[1], at: match[2] ? Number(match[2]) : null } : null;
}

export function reconcileKeeps(cookie, local) {
  const sources = [cookie, local].map(parseKeeps).filter(Boolean);
  if (!sources.length) return { value: "on", at: null };
  if (sources.length === 1) return sources[0];
  const [first, second] = sources;
  if (first.at !== null && second.at !== null && first.at !== second.at) return first.at > second.at ? first : second;
  // The same moment, or a copy an older page wrote without a time: which came last can't be told, so an off counts
  const value = ["s", "p"].filter((code) => first.value.includes(code) || second.value.includes(code)).join("") || "on";
  return { value, at: first.at ?? second.at };
}

export function encodeKeeps(record) {
  return record.at === null ? record.value : `${record.value}.${record.at}`;
}

export function stampKeeps(value, prior, now = Date.now()) {
  const at = Math.max(Math.floor(now), (prior?.at ?? 0) + 1);
  return { value, at };
}

/** Whether this browser refuses to keep anything for the page: reading `localStorage` throws, it isn't there, or it is empty and takes nothing.
 *  Storage that is only full still holds earlier choices, so it doesn't count */
export function storageBlocked(g = globalThis) {
  try {
    const store = g.localStorage;
    if (store.length) return false;
    store.setItem("neon1.probe", "1");
    store.removeItem("neon1.probe");
    return false;
  } catch { return true; }
}

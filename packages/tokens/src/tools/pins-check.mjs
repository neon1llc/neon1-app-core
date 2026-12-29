// tools/pins-check.mjs - Says when a product has fallen behind the shared @neon1llc packages, or holds one of them in two versions.
// A product that stays on an old copy keeps the flaws the newer one fixed, and they look like they came back. Two versions in one
// product fail at once. A pin that a newer version has waited for longer than DAYS fails too; until then it is a warning.
// Usage: node scripts/pins-check.mjs   (reading the registry needs NODE_AUTH_TOKEN with read:packages; without it only the first rule runs)

import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

export const DAYS = 7;
const DAY = 86_400_000;

/** Every @neon1llc package the manifests ask for, as { name: { version: [manifest, ...] } } */
export function pinned(manifests) {
  const found = {};
  for (const [file, json] of manifests) for (const kind of ["dependencies", "devDependencies"]) for (const [name, version] of Object.entries(json[kind] ?? {})) {
    if (name.startsWith("@neon1llc/") && /^\d/.test(version)) ((found[name] ??= {})[version] ??= []).push(file);
  }
  return found;
}

const order = (a, b) => { const [x, y] = [a, b].map((v) => v.split("-")[0].split(".").map(Number)); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

/** How a pin stands against the registry's publish times: the newest version, and how many whole days one newer than the pin has waited */
export function behind(version, times, now = Date.now()) {
  const newer = Object.keys(times).filter((v) => /^\d+\.\d+\.\d+$/.test(v) && order(v, version) > 0).sort(order);
  return newer.length ? { newest: newer.at(-1), days: Math.floor((now - Math.min(...newer.map((v) => Date.parse(times[v])))) / DAY) } : null;
}

function manifests(root) {
  const inside = (dir) => (existsSync(join(root, dir)) ? readdirSync(join(root, dir)).map((name) => `${dir}/${name}/package.json`) : []);
  return ["package.json", "tokens/package.json", ...inside("apps"), ...inside("packages")].filter((file) => existsSync(join(root, file))).map((file) => [file, JSON.parse(readFileSync(join(root, file), "utf8"))]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const say = (kind, words) => console.log(process.env.GITHUB_ACTIONS ? `::${kind}::${words}` : `${kind}: ${words}`);
  const env = { ...process.env, "npm_config_@neon1llc:registry": "https://npm.pkg.github.com", "npm_config_//npm.pkg.github.com/:_authToken": process.env.NODE_AUTH_TOKEN ?? "" };
  let failed = false;
  await Promise.all(Object.entries(pinned(manifests(process.cwd()))).map(async ([name, versions]) => {
    const all = Object.keys(versions);
    if (all.length > 1) { failed = true; say("error", `${name} is here in ${all.length} versions: ${all.map((v) => `${v} (${versions[v].join(", ")})`).join(" and ")}`); }
    let times;
    try { times = JSON.parse((await promisify(execFile)("npm", ["view", name, "time", "--json"], { env })).stdout); }
    catch { say("notice", `${name}: the registry didn't answer, so its age wasn't checked`); return; }
    for (const version of all) {
      const late = behind(version, times);
      if (!late) continue;
      if (late.days > DAYS) failed = true;
      say(late.days > DAYS ? "error" : "warning", `${name} ${version} is behind ${late.newest}, by ${late.days} day${late.days === 1 ? "" : "s"}`);
    }
  }));
  console.log(failed ? "pins-check: bring the versions named above up to date" : "pins-check: ok");
  process.exit(failed ? 1 : 0);
}

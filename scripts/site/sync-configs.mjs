/**
 * Puts what changed in public/packs/<id>/config.json on the website, through its admin API. Run by
 * .github/workflows/sync-configs.yml after a push; no database access and no npm install needed.
 *
 *   node scripts/site/sync-configs.mjs --base <commit>             what changed since that commit
 *   node scripts/site/sync-configs.mjs --base <commit> --dry-run   only show it
 *   node scripts/site/sync-configs.mjs --packs water-wave,kanha-ji   the whole config.json of these (overwrites the dashboard's)
 *
 * With --base only the keys that changed are sent: what was tuned in the dashboard stays, except where the
 * repo changed the very same key (then the repo wins, with a warning).
 *
 * It first waits until the site serves this commit's shader: an older site doesn't know the new keys.
 * Needs SITE_URL and JWT_SECRET (the one the site has).
 */
import { execFileSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The keys that differ between two versions of a config.json. */
export function changedKeys(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !same(before[k], after[k]));
}

/**
 * `live` with the repo's change from `before` to `after`. A key taken out of the file goes back to the site's default,
 * unless the site has another value by now: its default already, or one from the dashboard.
 * `overwritten`: keys tuned in the dashboard that the repo changed as well.
 */
export function mergeConfig(before, after, live) {
  const keys = changedKeys(before, after).filter((k) => k in after || (k in live && same(live[k], before[k])));
  const config = { ...live };
  for (const k of keys) {
    if (k in after) config[k] = after[k];
    else delete config[k];
  }
  // (a key that's new in the file has the default on the site: that isn't tuning)
  const overwritten = keys.filter((k) => k in before && k in live && !same(live[k], before[k]) && !same(live[k], after[k]));
  return { config, keys, overwritten };
}

/** The same token as an admin login (lib/server/jwt.ts), valid for 5 minutes. */
export function adminToken(secret, now = Math.floor(Date.now() / 1000)) {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const body = `${part({ alg: "HS256" })}.${part({ role: "admin", sub: "config-sync", iat: now, exp: now + 300 })}`;
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const FILE_RE = /^public\/packs\/([a-z0-9-]+)\/config\.json$/;

async function main() {
  const args = process.argv.slice(2);
  const option = (name) => (args.includes(name) ? (args[args.indexOf(name) + 1] ?? "") : "");
  const dryRun = args.includes("--dry-run");
  const base = option("--base");
  const whole = option("--packs").split(",").map((s) => s.trim()).filter(Boolean);
  const site = process.env.SITE_URL;
  const secret = process.env.JWT_SECRET;
  if (!site) throw new Error("SITE_URL is not set.");
  if (!secret || secret.length < 32) throw new Error("JWT_SECRET is not set (32+ characters): add it to the repository's secrets.");
  if (!base && !whole.length) throw new Error("Give --base <commit> or --packs <ids>.");
  if (whole.some((id) => !/^[a-z0-9-]+$/.test(id))) throw new Error("--packs takes ids like water-wave, separated by commas.");
  const waitMs = Number(process.env.DEPLOY_WAIT_MS ?? 15 * 60_000);

  const repoConfig = async (id) => JSON.parse(await readFile(path.join("public", "packs", id, "config.json"), "utf8"));
  /** id → [config.json at base, or null for all of it; config.json now] */
  const work = new Map();
  if (base) {
    for (const file of git("diff", "--name-only", "--diff-filter=AM", "--no-renames", base, "HEAD", "--", "public/packs").split("\n")) {
      const id = FILE_RE.exec(file)?.[1];
      if (!id) continue;
      let before = {};
      try {
        before = JSON.parse(git("show", `${base}:${file}`));
      } catch {
        // new since then
      }
      work.set(id, [before, await repoConfig(id)]);
    }
  }
  for (const id of whole) work.set(id, [null, await repoConfig(id)]);
  if (!work.size) return console.log("No config.json changed.");
  console.log(`To sync: ${[...work.keys()].join(", ")}`);

  const api = async (url, init = {}) => {
    const res = await fetch(new URL(url, site), {
      ...init,
      headers: { "Content-Type": "application/json", Cookie: `ad_session=${adminToken(secret)}` },
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error("The site refused the login: JWT_SECRET isn't the one the site has.");
    if (!res.ok) throw new Error(`${init.method ?? "GET"} ${url}: ${res.status} ${body.error ?? ""}`);
    return body;
  };

  if (!dryRun) {
    const wanted = createHash("sha256").update(await readFile(path.join("public", "shaders", "parallax.frag"))).digest("hex");
    const until = Date.now() + waitMs;
    for (;;) {
      const live = await fetch(new URL("/api/shader", site), { signal: AbortSignal.timeout(30_000) }).then((r) => r.json(), () => null);
      if (live?.sha256 === wanted) break;
      if (Date.now() >= until) throw new Error("The site still serves another shader: did the deployment fail? Nothing was changed. Run this again once it's live.");
      console.log("Waiting for the deployment...");
      await sleep(Math.min(20_000, waitMs));
    }
  }

  const live = new Map((await api("/api/admin/wallpapers")).map((w) => [w.id, w.config]));
  const failed = [];
  for (const [id, [before, after]] of work) {
    if (!live.has(id)) {
      console.log(`::warning::${id} isn't on the site yet: add it with npm run packs:upload -- ${id}`);
      continue;
    }
    const { config, keys, overwritten } = before ? mergeConfig(before, after, live.get(id)) : { config: after, keys: changedKeys(live.get(id), after), overwritten: [] };
    if (overwritten.length) console.log(`::warning::${id}: the repo replaces what the dashboard had for ${overwritten.join(", ")}`);
    if (!keys.some((k) => !same(config[k], live.get(id)[k]))) {
      console.log(`${id}: already up to date`);
      continue;
    }
    if (dryRun) {
      console.log(`${id}: would set ${keys.join(", ")}`);
      continue;
    }
    try {
      const saved = (await api(`/api/admin/wallpapers/${id}`, { method: "PATCH", body: JSON.stringify({ config }) })).find((w) => w.id === id).config;
      // The site drops keys it doesn't know.
      const lost = keys.filter((k) => k in config && !same(saved[k], config[k]));
      if (lost.length) throw new Error(`the site didn't take ${lost.join(", ")} (not in DEFAULT_CONFIG?)`);
      console.log(`${id}: ${keys.join(", ")}`);
    } catch (e) {
      console.log(`::error::${id}: ${e.message}`);
      failed.push(id);
    }
  }
  if (failed.length) throw new Error(`Not synced: ${failed.join(", ")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.log(`::error::${e.message}`);
    process.exitCode = 1;
  });
}

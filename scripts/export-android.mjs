/**
 * Writes android-dev/: everything the Android developer needs, copied from this repo, to share
 * as a zip. Run it again whenever the shader, the packs or the handoff change: it starts from scratch.
 *
 *   npm run android:export                 everything, including the reference frames (a few minutes)
 *   npm run android:export -- --no-frames  skip the frames (quick)
 *   npm run android:export -- --keep-frames  everything else, keeping the frames that are there (quick)
 *
 * android-dev/
 *   README.md                  what's here, and which commit it came from
 *   ANDROID_UPDATE_SUMMARY.md  the latest update on one page: read first
 *   CLAUDE.md                  a note on this package + ANDROID_HANDOFF.md, for the Android repo
 *   assets/                    copy into app/src/main/assets/
 *     shaders/parallax.frag
 *     packs/index.json
 *     packs/<id>/image.webp, depth.png, config.json, and bg.webp / loop.mp4 where index.json
 *       has "bg": true / "loop": true
 *   reference/                 to port from and compare with, not to ship
 *     lib/motion.ts, lib/crop.ts, lib/interact.ts, lib/shaderVariant.ts, components/DepthViewer.tsx, WALLPAPER_PARAMS.md
 *     frames/<id>/rest.webp, left.webp, right.webp, effects.webp
 *     touch/<id>/*.webp        the touch effects, moment by moment. Not made here: kept from run to run
 *
 * The frames are the web preview's own renders at 1080 × 2400, so the Android side has a
 * correct answer to compare with. They need a production build and Chrome (or Edge); set
 * CHROME_PATH if it isn't found.
 */
import { execSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "android-dev");
/** The pack files the app uses (thumb.webp is for the web preview only). */
const PACK_FILES = ["image.webp", "depth.png", "config.json"];
const REFERENCE = ["lib/motion.ts", "lib/crop.ts", "lib/interact.ts", "lib/shaderVariant.ts", "components/DepthViewer.tsx", "WALLPAPER_PARAMS.md"];
const keepFrames = process.argv.includes("--keep-frames");
const withFrames = !process.argv.includes("--no-frames");

/** Reference frames: preview query for each. Full tilt holds uOffset at (∓1, vertical). */
const FRAMES = {
  rest: "tilt=center&fx=0",
  left: "tilt=left&fx=0",
  right: "tilt=right&fx=0",
  effects: "tilt=center",
};
/** A 20:9 phone: 540 × 1200 CSS px (the preview's phone layout) at 2× = 1080 × 2400. */
const FRAME_W = 1080;
const FRAME_H = 2400;
const PORT = 3199;
const TABS = 3;
const FRAME_TIMEOUT_MS = 30_000;
/** After the wallpaper has loaded: its config arrives and the 0.9 s unlock zoom settles. */
const SETTLE_MS = 1500;

const copy = async (from, to) => {
  await mkdir(path.dirname(path.join(OUT, to)), { recursive: true });
  await cp(path.join(ROOT, from), path.join(OUT, to));
};

// Which version of the web repo this is, so both sides know what they're comparing.
const git = (cmd) => {
  try {
    return execSync(`git ${cmd}`, { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    return "";
  }
};
const commit = git("rev-parse --short HEAD") || "unknown";
// Only the files copied here count: other uncommitted work doesn't change this package.
const sources = ["ANDROID_HANDOFF.md", "ANDROID_UPDATE_SUMMARY.md", "public/shaders", "public/packs", ...REFERENCE];
const dirty = git(`status --porcelain -- ${sources.join(" ")}`) ? " plus uncommitted changes" : "";
const date = new Date().toISOString().slice(0, 10);
const version = `commit \`${commit}\`${dirty}, ${date}`;

// Start from scratch, except for the pictures this run doesn't make.
const kept = ["touch", ...(keepFrames ? ["frames"] : [])];
for (const e of await readdir(OUT).catch(() => [])) if (e !== "reference") await rm(path.join(OUT, e), { recursive: true, force: true });
for (const e of await readdir(path.join(OUT, "reference")).catch(() => []))
  if (!kept.includes(e)) await rm(path.join(OUT, "reference", e), { recursive: true, force: true });

await copy("public/shaders/parallax.frag", "assets/shaders/parallax.frag");
await copy("public/packs/index.json", "assets/packs/index.json");
const packs = JSON.parse(await readFile(path.join(ROOT, "public/packs/index.json"), "utf8"));
for (const { id, bg, loop } of packs) {
  for (const f of PACK_FILES) await copy(`public/packs/${id}/${f}`, `assets/packs/${id}/${f}`);
  // Optional, listed in index.json: the background layer (npm run bg) and a video loop.
  if (bg) await copy(`public/packs/${id}/bg.webp`, `assets/packs/${id}/bg.webp`);
  if (loop) await copy(`public/packs/${id}/loop.mp4`, `assets/packs/${id}/loop.mp4`);
}
for (const f of REFERENCE) await copy(f, `reference/${f}`);
await copy("ANDROID_UPDATE_SUMMARY.md", "ANDROID_UPDATE_SUMMARY.md");

if (withFrames && !keepFrames) await renderFrames();

// ---- CLAUDE.md: a note on this package, then the handoff ----
const framesNote = withFrames
  ? `- **Compare with \`reference/frames/<id>/\`**, not the \`/preview\` links below (the web preview
  isn't part of this package). They are the web preview's own renders of each pack with its
  \`config.json\`, at **1080 × 2400** (a 20:9 phone), unlock zoom finished:
  - \`rest.webp\`: no tilt, \`uOffset = (0, 0)\`.
  - \`left.webp\` / \`right.webp\`: full tilt, \`uOffset = (-1, vertical)\` / \`(1, vertical)\`
    (\`vertical\` from the pack's config.json).
  - These three have the animated effects off (every effect the handoff marks as animating
    all the time is 0; \`uSheen\`, \`uLight\`, \`uFlare\` and \`uDof\` stay on), so they don't depend on time. Render the same on Android and they should
    match closely: same crop, orientation, colours, and the same near/far shift at the edges.
    Frost stays on (nothing wiped), and the clock shows 10:10:00: set the same time to compare.
  - \`effects.webp\`: no tilt, effects on, to show the intended look. These animate, so compare
    the look, not the pixels.`
  : `- Reference frames weren't included in this export: ask for a package with frames
  (\`npm run android:export\` in the web repo).`;
const prelude = `# Android handoff package

> **Read this first.** This file comes from the web repo as part of a zip package
> (${version}). The web repo is the source of truth; you don't have it, so in this package:
>
> - Paths below are web repo paths. Here: \`public/shaders/parallax.frag\` → \`assets/shaders/parallax.frag\`,
>   \`public/packs/…\` → \`assets/packs/…\`, \`lib/…\` and \`components/…\` → \`reference/lib/…\`, \`reference/components/…\`.
${framesNote.replace(/^/gm, "> ")}
> - Section 2's sync options (submodule, download) don't apply: a newer zip replaces this
>   package's files as a whole. Report mismatches to the web side instead of changing the shader.

---

`;
const handoff = await readFile(path.join(ROOT, "ANDROID_HANDOFF.md"), "utf8");
await writeFile(path.join(OUT, "CLAUDE.md"), prelude + handoff);

await writeFile(
  path.join(OUT, "README.md"),
  `# Android handoff package

From the web repo, ${version}. Don't edit these files here: changes are made in the web repo and
exported again (\`npm run android:export\`).

| Folder / file | What to do with it |
|---|---|
| \`ANDROID_UPDATE_SUMMARY.md\` | **Read this first:** the latest update on one page. |
| \`CLAUDE.md\` | Put it in the root of the Android repo. It's the full spec: rules, uniforms, motion maths, lifecycle and a "done when" checklist. A coding assistant reads it automatically. |
| \`assets/\` | Copy into \`app/src/main/assets/\`. Load from there, not from \`res/drawable\` (drawables get rescaled). |
| \`assets/shaders/parallax.frag\` | The fragment shader. Use it byte for byte. |
| \`assets/packs/\` | ${packs.length} wallpapers. \`index.json\` lists them; each has \`image.webp\`, \`depth.png\` and \`config.json\`, and \`bg.webp\` (the background layer) / \`loop.mp4\` (a video loop) where \`index.json\` has \`"bg": true\` / \`"loop": true\`. |
| \`reference/touch/\` | The touch effects, moment by moment, to compare with. |
| \`reference/\` | The web code the Android side ports from (motion, framing, how the uniforms are set). Not shipped in the app. |
${withFrames ? "| `reference/frames/` | How each wallpaper must look on a 1080 × 2400 phone: at rest, at full left and right tilt, and with effects. Compare the Android render with these (see the top of CLAUDE.md). |\n" : ""}`,
);

console.log(`Wrote ${path.relative(ROOT, OUT)}/ from ${version.replace(/`/g, "")}: ${packs.length} packs${withFrames ? ", with frames" : ""}.`);

// ---- Reference frames ----

/** Renders every pack's frames with the production preview in headless Chrome. */
async function renderFrames() {
  const chrome = findChrome();
  if (!chrome) throw new Error("Chrome or Edge not found: set CHROME_PATH, or run with --no-frames.");

  console.log("Building the preview for the reference frames...");
  execSync("npx next build", { cwd: ROOT, stdio: "inherit" });

  const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
    cwd: ROOT,
    shell: process.platform === "win32",
    detached: process.platform !== "win32",
    stdio: "ignore",
    env: { ...process.env, PREVIEW_PUBLIC: "1" }, // /preview is admin-only otherwise (proxy.ts)
  });
  const tmp = await mkdtemp(path.join(os.tmpdir(), "android-frames-"));
  let browser;
  try {
    await waitForServer(`http://localhost:${PORT}/preview`);
    browser = await startChrome(chrome, tmp);
    const jobs = packs.flatMap(({ id }) => Object.entries(FRAMES).map(([name, query]) => ({ id, name, query })));
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        await renderFrame(browser.port, job);
        console.log(`  frame ${job.id}/${job.name}`);
      }
    };
    await Promise.all(Array.from({ length: TABS }, worker));
  } finally {
    if (browser) await browser.stop();
    stopServer(server);
    await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(() => {});
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** One headless Chrome for all frames, driven over its DevTools port. Uses the GPU: the CPU takes most of a minute per frame. */
async function startChrome(chrome, profile) {
  const child = spawn(
    chrome,
    ["--headless=new", "--remote-debugging-port=0", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--user-data-dir=${profile}`, "about:blank"],
    { stdio: "ignore" },
  );
  const exited = new Promise((resolve) => child.on("exit", resolve));
  const stop = async () => {
    child.kill();
    await Promise.race([exited, sleep(5000)]);
  };
  // Chrome writes the port it picked here.
  for (let i = 0; i < 60; i++) {
    const text = await readFile(path.join(profile, "DevToolsActivePort"), "utf8").catch(() => "");
    if (text.includes("\n")) return { port: Number(text.split("\n")[0]), stop };
    await sleep(250);
  }
  await stop();
  throw new Error("Chrome didn't start.");
}

async function renderFrame(port, { id, name, query }) {
  let png;
  for (let attempt = 1; !png; attempt++) {
    try {
      png = await screenshot(port, `http://localhost:${PORT}/preview?pack=${id}&clean=1&${query}`);
    } catch (e) {
      if (attempt === 3) throw new Error(`${id}/${name}: ${e.message}`);
      console.log(`  retry ${id}/${name} (${e.message})`);
    }
  }
  const { width, height } = await sharp(png).metadata();
  if (width !== FRAME_W || height !== FRAME_H) throw new Error(`${id}/${name}: frame is ${width}×${height}, not ${FRAME_W}×${FRAME_H}`);
  const out = path.join(OUT, "reference", "frames", id, `${name}.webp`);
  await mkdir(path.dirname(out), { recursive: true });
  await sharp(png).webp({ quality: 88 }).toFile(out);
}

/** Opens the page in a new tab, waits until the wallpaper shows, and returns a PNG of it. */
async function screenshot(port, url) {
  const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  const pending = new Map();
  let lastId = 0;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    pending.get(m.id)?.(m);
    pending.delete(m.id);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      pending.set(id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
  const shoot = async () => {
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error("no connection to Chrome"));
    });
    await send("Emulation.setFocusEmulationEnabled", { enabled: true }); // background tabs keep drawing
    await send("Emulation.setDeviceMetricsOverride", { width: FRAME_W / 2, height: FRAME_H / 2, deviceScaleFactor: 2, mobile: false });
    await send("Page.navigate", { url });
    // Clean view is on (no Controls button) and the wallpaper has loaded.
    const ready = `!!document.querySelector("canvas") && !/Loading|Controls|Could not/.test(document.body.innerText)`;
    while (!(await send("Runtime.evaluate", { expression: ready })).result.value) await sleep(150);
    await sleep(SETTLE_MS);
    return Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64");
  };
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("timed out")), FRAME_TIMEOUT_MS);
  });
  const shot = shoot();
  shot.catch(() => {}); // after a timeout, its own failure doesn't matter
  try {
    return await Promise.race([shot, timeout]);
  } finally {
    clearTimeout(timer);
    ws.close();
    await fetch(`http://127.0.0.1:${port}/json/close/${tab.id}`).catch(() => {});
  }
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ];
  return candidates.find((c) => c && existsSync(c));
}

async function waitForServer(url) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`The preview server didn't start on port ${PORT}.`);
}

function stopServer(server) {
  if (process.platform === "win32") execSync(`taskkill /PID ${server.pid} /T /F`, { stdio: "ignore" });
  else process.kill(-server.pid);
}

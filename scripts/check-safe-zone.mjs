/**
 * Checks every pack: does its subject (people, cars, drops..., found in the depth map) stay
 * inside the safe zone, the part of the image that is on screen on every phone (16:9 to 21:9)
 * even at full tilt? Uses the same maths as the preview (lib/crop.ts).
 *
 *   npm run check:safe                  every pack
 *   npm run check:safe -- --only street only packs whose id contains "street"
 *   npm run check:safe -- --near 0.5    count depth >= 0.5 as near (default 0.6)
 *   npm run check:safe -- --tune        set each pack's movement to its safe limit (see below),
 *                                       and zoom to the least that movement needs. More movement
 *                                       needs more zoom, so with smart fit the blurred bands grow:
 *                                       it stops before they pass 15% (or grow at all, if they
 *                                       already did)
 *   Warns too when smart fit has to zoom out a lot (big blurred bands): outpaint those.
 *
 * Depth breaking: at full tilt, near objects uncover background the photo doesn't have, and
 * the pixels there get stretched. lib/stretch.ts runs the shader's ray-march to measure how much
 * of the image is stretched, and finds the largest movement that keeps it under 2.5%. A pack with
 * a background layer (bg.webp, npm run bg) shows painted background in those gaps instead, so
 * there only slopes count, and the movement may go up to 0.16 instead of 0.12.
 *   npm run check:safe -- --strict      exit with code 1 if any pack has a warning (for CI)
 *   npm run check:safe -- --fix         detect each pack's subject and write it to config.json,
 *                                       with fit "smart" (or "cover" when no single subject is found)
 *
 * The subject is what stands out in depth.png or is near (findSubject in lib/crop.ts), without
 * the ground band at the bottom and framing at the edges (walls, a ceiling): cutting those is fine.
 * With fit "smart" the subject is never cut off: the report then also shows how far each
 * phone shape zooms out to keep it on screen (the rest of the screen gets a blurred fill).
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { NEAR_DEPTH, NO_SUBJECT_AREA, PHONES, checkSafeZone, cropWindow, detectSubject, safeZone } from "../lib/crop.ts";
import { DEFAULT_CONFIG, minZoom } from "../lib/motion.ts";
import { SAFE_STRETCH_SHARE, depthGrid, maxMovement, safeMovement, stretchShare } from "../lib/stretch.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const PACKS = path.join(ROOT, "public", "packs");
/** Warn when more than this share of a pack's near pixels is cut off on one side. */
const WARN_SHARE = 0.01;
/** Warn when smart fit zooms out more than this on some phone: the blurred bands get big. */
const WARN_ZOOM_OUT = 0.15;

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const only = arg("--only");
const nearDepth = arg("--near") ? Number(arg("--near")) : NEAR_DEPTH;
const strict = args.includes("--strict");
const fix = args.includes("--fix");
const tune = args.includes("--tune");

const pct = (v) => `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`;

const packs = JSON.parse(await readFile(path.join(PACKS, "index.json"), "utf8")).filter(
  (p) => !only || p.id.includes(only),
);
if (!packs.length) {
  console.log("No packs found. Run npm run depth first.");
  process.exit(0);
}

console.log(
  `Safe zone + depth check: phones 16:9 to 21:9, full tilt${fix ? " (writing subjects)" : ""}${tune ? " (tuning movement)" : ""}\n`,
);
let warnings = 0;
for (const pack of packs) {
  const dir = path.join(PACKS, pack.id);
  let saved = {};
  try {
    saved = JSON.parse(await readFile(path.join(dir, "config.json"), "utf8"));
  } catch {
    // no config.json: defaults
  }
  const { data, info } = await sharp(path.join(dir, "depth.png")).greyscale().raw().toBuffer({ resolveWithObject: true });
  if (fix) {
    const subject = detectSubject(data, info.width, info.height, nearDepth);
    const area = (subject[2] - subject[0]) * (subject[3] - subject[1]);
    saved = { ...saved, fit: area >= NO_SUBJECT_AREA ? "cover" : "smart", subject };
    await writeFile(path.join(dir, "config.json"), JSON.stringify({ ...DEFAULT_CONFIG, ...saved }, null, 2) + "\n");
  }
  // How far can it move before the depth breaks?
  const grid = depthGrid(data, info.width, info.height);
  const vertical = { ...DEFAULT_CONFIG, ...saved }.vertical;
  const bg = Boolean(pack.bg); // has a background layer
  const safeMove = safeMovement(grid, vertical, SAFE_STRETCH_SHARE, bg);
  if (tune) {
    const before = { ...DEFAULT_CONFIG, ...saved };
    const zoomFor = (m) => Math.round((minZoom(m, before.focusDepth) + 0.01) * 1000) / 1000;
    const worstZoomOut = (c) => Math.max(...PHONES.map((d) => cropWindow(d.w / d.h, pack.width / pack.height, c).zoomOut));
    const limit = Math.max(1 + WARN_ZOOM_OUT, before.fit === "smart" ? worstZoomOut(before) : 0);
    let m = safeMove;
    while (m > 0.02 && before.fit === "smart" && worstZoomOut({ ...before, movement: m, zoom: zoomFor(m) }) > limit + 1e-6) {
      m = Math.round((m - 0.005) * 1000) / 1000;
    }
    saved = { ...saved, movement: m, zoom: zoomFor(m) };
    await writeFile(path.join(dir, "config.json"), JSON.stringify({ ...DEFAULT_CONFIG, ...saved }, null, 2) + "\n");
  }
  const config = { ...DEFAULT_CONFIG, ...saved };
  const stretched = stretchShare(grid, config.movement, config.vertical, bg);
  const imageAspect = pack.width / pack.height;
  const zone = safeZone(imageAspect, config);
  const report = checkSafeZone(data, info.width, info.height, zone, nearDepth);

  // Smart fit: how far each phone shape zooms out to keep the subject on screen.
  let fitText = "fit cover";
  let zoomOut = 1;
  if (config.fit === "smart") {
    const outs = PHONES.map((d) => ({ label: d.label.replace("Phone ", ""), out: cropWindow(d.w / d.h, imageAspect, config).zoomOut }));
    const worst = outs.reduce((a, b) => (b.out > a.out ? b : a));
    zoomOut = worst.out;
    fitText = worst.out > 1.001 ? `smart fit, zooms out up to ${pct(worst.out - 1)} (${worst.label})` : "smart fit, full screen on every phone";
  }

  const problems = [];
  const [sx0, sy0, sx1, sy1] = config.subject;
  const noSubject = (sx1 - sx0) * (sy1 - sy0) >= NO_SUBJECT_AREA;
  if (config.fit === "cover" && noSubject) fitText += " (no single subject)";
  const cut = Object.entries(report.sides).filter(([, share]) => share > WARN_SHARE);
  if (cut.length && !(config.fit === "cover" && noSubject)) {
    const sides = cut.sort((a, b) => b[1] - a[1]).map(([side, share]) => `${side} ${pct(share)}`);
    problems.push(`subject cut: ${sides.join(", ")}`);
  }
  if (zoomOut > 1 + WARN_ZOOM_OUT) problems.push("big blurred bands: outpaint this image");
  if (stretched > SAFE_STRETCH_SHARE) problems.push(`depth stretches ${pct(stretched)} at full tilt: lower movement to ${safeMove.toFixed(3)}`);
  const moveText = `movement ${config.movement.toFixed(3)} (safe up to ${safeMove.toFixed(3)}${safeMove >= maxMovement(bg) ? ", the max" : ""}${bg ? ", bg layer" : ""})`;
  const line = `${pack.id.padEnd(22)} ${moveText} · ${fitText}`;
  if (!problems.length) {
    console.log(`  ok    ${line}`);
    continue;
  }
  warnings++;
  console.log(`  WARN  ${line} · ${problems.join(" · ")}`);
}

console.log(
  warnings
    ? `\n${warnings} of ${packs.length} packs need a look. "Subject cut" = share of the subject outside the safe zone, per side.` +
        "\nFix: fit \"smart\" with a subject box (--fix, or the preview), or outpaint the image (npm run prep:outpaint, IMAGE_SPEC.md)."
    : `\nAll ${packs.length} packs keep their subject on screen on every phone.`,
);
if (strict && warnings) process.exit(1);

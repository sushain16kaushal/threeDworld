"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DepthViewer from "@/components/DepthViewer";
import { hasTouch, uses } from "@/lib/interact";
import { useMotionInput, type MotionSource } from "@/lib/useMotionInput";
import { DEFAULT_CONFIG, MotionController, TILT_RANGE_DEG, edgeCheck, minZoom, type WallpaperConfig } from "@/lib/motion";
import {
  DEVICES,
  checkSafeZone,
  cropWindow,
  detectSubject,
  findSubject,
  safeZone,
  type DeviceId,
  type Rect,
} from "@/lib/crop";
import { packFiles, type PackInfo } from "@/lib/packs";
import { SAFE_STRETCH_SHARE, depthGrid, safeMovement, stretchShare } from "@/lib/stretch";

/**
 * A wallpaper to tune. Local packs (public/packs) only need the PackInfo fields; the admin
 * dashboard also passes the files (ImageKit URLs) and the saved config.
 */
export type EditorPack = PackInfo & {
  files?: { image: string; depth: string; thumb: string; bg?: string | null; loop?: string | null };
  config?: WallpaperConfig;
};
const filesOf = (p: EditorPack) => p.files ?? packFiles(p.id);
/** The pack's background layer (bg.webp), if it has one. */
const bgOf = (p: EditorPack) => (p.files ? (p.files.bg ?? null) : p.bg ? packFiles(p.id).bg : null);
/** The pack's video loop (loop.mp4), if it has one. */
const loopOf = (p: EditorPack) => (p.files ? (p.files.loop ?? null) : p.loop ? packFiles(p.id).loop : null);

/** config.json as exported: rounded so the numbers are easy to read and copy. */
const toExportJson = (c: WallpaperConfig) =>
  JSON.stringify(
    {
      movement: +c.movement.toFixed(3),
      zoom: +c.zoom.toFixed(3),
      smoothing: +c.smoothing.toFixed(2),
      spring: +c.spring.toFixed(2),
      autoSway: c.autoSway,
      vertical: +c.vertical.toFixed(2),
      sensitivity: +c.sensitivity.toFixed(2),
      focusDepth: +c.focusDepth.toFixed(2),
      dof: +c.dof.toFixed(2),
      sheen: +c.sheen.toFixed(2),
      glow: +c.glow.toFixed(2),
      fog: +c.fog.toFixed(2),
      rain: +c.rain.toFixed(2),
      surf: +c.surf.toFixed(2),
      sparkle: +c.sparkle.toFixed(2),
      leaves: +c.leaves.toFixed(2),
      fireflies: +c.fireflies.toFixed(2),
      stars: +c.stars.toFixed(2),
      light: +c.light.toFixed(2),
      ripple: +c.ripple.toFixed(2),
      dust: +c.dust.toFixed(2),
      drift: +c.drift.toFixed(2),
      spin: +c.spin.toFixed(2),
      spinArea: c.spinArea.map((v) => +v.toFixed(3)),
      spinAngle: Math.round(c.spinAngle),
      fall: +c.fall.toFixed(2),
      fallArea: c.fallArea.map((v) => +v.toFixed(3)),
      flicker: +c.flicker.toFixed(2),
      traffic: +c.traffic.toFixed(2),
      flare: +c.flare.toFixed(2),
      flareAt: c.flareAt.map((v) => +v.toFixed(3)),
      glass: +c.glass.toFixed(2),
      glassArea: c.glassArea.map((v) => +v.toFixed(3)),
      wind: +c.wind.toFixed(2),
      windArea: c.windArea.map((v) => +v.toFixed(3)),
      petals: +c.petals.toFixed(2),
      snow: +c.snow.toFixed(2),
      snowFront: +c.snowFront.toFixed(2),
      frost: +c.frost.toFixed(2),
      frostArea: c.frostArea.map((v) => +v.toFixed(3)),
      fireworks: +c.fireworks.toFixed(2),
      midnight: +c.midnight.toFixed(2),
      clock: +c.clock.toFixed(2),
      clockArea: c.clockArea.map((v) => +v.toFixed(3)),
      mist: +c.mist.toFixed(2),
      mistArea: c.mistArea.map((v) => +v.toFixed(3)),
      drone: +c.drone.toFixed(2),
      overcharge: +c.overcharge.toFixed(2),
      powerArea: c.powerArea.map((v) => +v.toFixed(3)),
      lantern: +c.lantern.toFixed(2),
      lanternArea: c.lanternArea.map((v) => +v.toFixed(3)),
      puddles: +c.puddles.toFixed(2),
      puddleArea: c.puddleArea.map((v) => +v.toFixed(3)),
      hover: +c.hover.toFixed(2),
      carArea: c.carArea.map((v) => +v.toFixed(3)),
      carLights: c.carLights.map((v) => +v.toFixed(3)),
      engine: +c.engine.toFixed(2),
      boost: +c.boost.toFixed(2),
      paint: +c.paint.toFixed(2),
      tapRipple: +c.tapRipple.toFixed(2),
      tapRippleFlat: +c.tapRippleFlat.toFixed(2),
      petalBurst: +c.petalBurst.toFixed(2),
      neonPulse: +c.neonPulse.toFixed(2),
      sparks: +c.sparks.toFixed(2),
      gravity: +c.gravity.toFixed(2),
      steam: +c.steam.toFixed(2),
      steamArea: c.steamArea.map((v) => +v.toFixed(3)),
      haze: +c.haze.toFixed(2),
      hazeArea: c.hazeArea.map((v) => +v.toFixed(3)),
      trail: +c.trail.toFixed(2),
      touchGlow: +c.touchGlow.toFixed(2),
      wake: +c.wake.toFixed(2),
      dayNight: +c.dayNight.toFixed(2),
      timeStop: +c.timeStop.toFixed(2),
      skyLanterns: +c.skyLanterns.toFixed(2),
      starHeart: +c.starHeart.toFixed(2),
      villageLights: +c.villageLights.toFixed(2),
      countdown: +c.countdown.toFixed(2),
      blizzard: +c.blizzard.toFixed(2),
      sleigh: +c.sleigh.toFixed(2),
      smoke: +c.smoke.toFixed(2),
      heartAt: c.heartAt.map((v) => +v.toFixed(3)),
      treeAt: c.treeAt.map((v) => +v.toFixed(3)),
      lakeArea: c.lakeArea.map((v) => +v.toFixed(3)),
      smokeAt: c.smokeAt.map((v) => +v.toFixed(3)),
      bioTrail: +c.bioTrail.toFixed(2),
      moonGlow: +c.moonGlow.toFixed(2),
      waveSurge: +c.waveSurge.toFixed(2),
      dolphin: +c.dolphin.toFixed(2),
      bloodMoon: +c.bloodMoon.toFixed(2),
      starRain: +c.starRain.toFixed(2),
      curlAt: c.curlAt.map((v) => +v.toFixed(3)),
      crestAt: c.crestAt.map((v) => +v.toFixed(3)),
      accretion: +c.accretion.toFixed(2),
      infall: +c.infall.toFixed(2),
      jets: +c.jets.toFixed(2),
      cockpit: +c.cockpit.toFixed(2),
      warp: +c.warp.toFixed(2),
      cityLights: +c.cityLights.toFixed(2),
      nightLights: +c.nightLights.toFixed(2),
      planetGlow: +c.planetGlow.toFixed(2),
      supernova: +c.supernova.toFixed(2),
      crystalBreath: +c.crystalBreath.toFixed(2),
      crystalPulse: +c.crystalPulse.toFixed(2),
      aurora: +c.aurora.toFixed(2),
      ringFlow: +c.ringFlow.toFixed(2),
      ringPulse: +c.ringPulse.toFixed(2),
      ringSize: +c.ringSize.toFixed(2),
      meteors: +c.meteors.toFixed(2),
      planetBig: c.planetBig.map((v) => +v.toFixed(3)),
      planetMid: c.planetMid.map((v) => +v.toFixed(3)),
      planetSmall: c.planetSmall.map((v) => +v.toFixed(3)),
      crystalAt: c.crystalAt.map((v) => +v.toFixed(3)),
      visorAt: c.visorAt.map((v) => +v.toFixed(3)),
      holeArea: c.holeArea.map((v) => +v.toFixed(3)),
      radarArea: c.radarArea.map((v) => +v.toFixed(3)),
      globeArea: c.globeArea.map((v) => +v.toFixed(3)),
      stormAt: c.stormAt.map((v) => +v.toFixed(3)),
      homeAt: c.homeAt.map((v) => +v.toFixed(3)),
      horizon: +c.horizon.toFixed(3),
      wipeDepth: +c.wipeDepth.toFixed(2),
      wipeRefreezeSec: +c.wipeRefreezeSec.toFixed(2),
      wipeRadius: +c.wipeRadius.toFixed(3),
      burstDepth: +c.burstDepth.toFixed(2),
      burstRiseSec: +c.burstRiseSec.toFixed(2),
      burstLifeSec: +c.burstLifeSec.toFixed(2),
      burstChargeMs: Math.round(c.burstChargeMs),
      touchDepth: +c.touchDepth.toFixed(2),
      unlockZoom: +c.unlockZoom.toFixed(2),
      focusX: +c.focusX.toFixed(3),
      focusY: +c.focusY.toFixed(3),
      fit: c.fit,
      subject: c.subject.map((v) => +v.toFixed(3)),
    },
    null,
    2,
  );

/** depth.png scaled down to this width for the safe-zone check in the browser. */
const DEPTH_SAMPLE_WIDTH = 120;
type DepthSamples = { url: string; data: Uint8Array; w: number; h: number };

/** Loads a depth map as one byte per pixel (white = near), scaled down for quick checks. */
function useDepthSamples(url: string | undefined) {
  const [samples, setSamples] = useState<DepthSamples | null>(null);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const img = new Image();
    // ImageKit is another origin: without CORS the canvas is tainted and can't be read.
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const w = DEPTH_SAMPLE_WIDTH;
      const h = Math.round((w * img.naturalHeight) / img.naturalWidth);
      const ctx = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", {
        willReadFrequently: true,
      });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const rgba = ctx.getImageData(0, 0, w, h).data;
      const data = new Uint8Array(w * h);
      for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4];
      setSamples({ url, data, w, h });
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);
  return samples?.url === url ? samples : null;
}

/** Stress test tilts: full left/right with a little up, like a real tilt. */
const HOLD_LEFT = { x: -1, y: 1 };
const HOLD_RIGHT = { x: 1, y: 1 };
const HOLD_CENTER = { x: 0, y: 0 };
const HOLDS = { live: null, center: HOLD_CENTER, left: HOLD_LEFT, right: HOLD_RIGHT } as const;
type Hold = keyof typeof HOLDS;

type EffectKey =
  | "sheen"
  | "light"
  | "flare"
  | "glow"
  | "flicker"
  | "fog"
  | "drift"
  | "dust"
  | "rain"
  | "glass"
  | "surf"
  | "sparkle"
  | "ripple"
  | "fall"
  | "spin"
  | "traffic"
  | "wind"
  | "leaves"
  | "petals"
  | "snow"
  | "frost"
  | "fireworks"
  | "midnight"
  | "clock"
  | "mist"
  | "drone"
  | "overcharge"
  | "lantern"
  | "puddles"
  | "hover"
  | "engine"
  | "boost"
  | "paint"
  | "tapRipple"
  | "petalBurst"
  | "neonPulse"
  | "sparks"
  | "gravity"
  | "steam"
  | "haze"
  | "trail"
  | "touchGlow"
  | "wake"
  | "dayNight"
  | "timeStop"
  | "skyLanterns"
  | "starHeart"
  | "villageLights"
  | "countdown"
  | "blizzard"
  | "sleigh"
  | "smoke"
  | "bioTrail"
  | "moonGlow"
  | "waveSurge"
  | "dolphin"
  | "bloodMoon"
  | "starRain"
  | "accretion"
  | "infall"
  | "jets"
  | "cockpit"
  | "warp"
  | "cityLights"
  | "nightLights"
  | "planetGlow"
  | "supernova"
  | "crystalBreath"
  | "crystalPulse"
  | "aurora"
  | "ringFlow"
  | "ringPulse"
  | "meteors"
  | "fireflies"
  | "stars";

/** Effects that animate all the time (fx=0 turns them off, for frames that don't depend on time). */
const ANIMATED: EffectKey[] = [
  "glow",
  "flicker",
  "fog",
  "drift",
  "dust",
  "rain",
  "glass",
  "surf",
  "sparkle",
  "ripple",
  "fall",
  "spin",
  "traffic",
  "wind",
  "leaves",
  "petals",
  "snow",
  "fireworks",
  "midnight",
  "mist",
  "hover",
  "haze",
  "smoke",
  "skyLanterns",
  "starHeart",
  "villageLights",
  "accretion",
  "cockpit",
  "nightLights",
  "crystalBreath",
  "ringFlow",
  "fireflies",
  "stars",
];
const ANIMATED_OFF = Object.fromEntries(ANIMATED.map((k) => [k, 0])) as Partial<WallpaperConfig>;

/** Where an effect happens, drawn on the crop map: a box, or a point for the flare. */
type PlaceKey = "spinArea" | "fallArea" | "glassArea" | "windArea" | "frostArea" | "clockArea" | "mistArea" | "powerArea" | "lanternArea" | "puddleArea" | "carArea" | "steamArea" | "hazeArea" | "lakeArea" | "holeArea" | "radarArea" | "globeArea" | "planetBig" | "planetMid" | "planetSmall" | PointKey;
type PointKey = "flareAt" | "smokeAt" | "heartAt" | "treeAt" | "curlAt" | "crestAt" | "homeAt" | "stormAt" | "crystalAt" | "visorAt";
const POINTS: readonly string[] = ["flareAt", "smokeAt", "heartAt", "treeAt", "curlAt", "crestAt", "homeAt", "stormAt", "crystalAt", "visorAt"] satisfies PointKey[];
/** The places that are a point, not a box. */
const isPoint = (k: string): k is PointKey => POINTS.includes(k);
type MapMode = "focus" | "subject" | PlaceKey;
const PLACES: Record<PlaceKey, { effect: EffectKey; button: string; hint: string }> = {
  spinArea: { effect: "spin", button: "Draw disk", hint: "Drag a box around the disk, as if it weren't tilted (then set its angle)." },
  fallArea: { effect: "fall", button: "Draw waterfall", hint: "Drag a box around the falling water." },
  glassArea: { effect: "glass", button: "Draw glass", hint: "Drag a box over the glass the rain runs down." },
  windArea: {
    effect: "wind",
    button: "Draw wind",
    hint: "Drag a box over what the wind moves: loose hair, a dress, grass, leaves. Its edges stay put, the middle sways most.",
  },
  frostArea: { effect: "frost", button: "Draw frost", hint: "Drag a box over the window glass. The frame and what stands in front of it stay clear." },
  clockArea: { effect: "clock", button: "Draw clock", hint: "Drag a box around the round clock face." },
  mistArea: { effect: "mist", button: "Draw mist", hint: "Drag a box over the city the mist rolls over. Near objects stay in front of it." },
  powerArea: { effect: "overcharge", button: "Draw power", hint: "Drag a box over everything with lights. Leave the sky and the moon out." },
  lanternArea: { effect: "lantern", button: "Draw lantern", hint: "Drag a box around the lantern." },
  puddleArea: { effect: "puddles", button: "Draw puddles", hint: "Drag a box over the wet ground, from the horizon (eye level) down to the bottom." },
  carArea: { effect: "hover", button: "Draw car", hint: "Drag a box right around the vehicle." },
  steamArea: { effect: "steam", button: "Draw steam", hint: "Drag a box over the steamed-up glass." },
  hazeArea: { effect: "haze", button: "Draw haze", hint: "Drag a box over where the haze drifts. Near objects stay in front of it." },
  lakeArea: { effect: "skyLanterns", button: "Draw lake", hint: "Drag a box over the water that mirrors the lanterns, from its far shore down." },
  heartAt: { effect: "starHeart", button: "Place heart", hint: "Click where the middle of the heart goes, in the open sky." },
  treeAt: { effect: "villageLights", button: "Place tree", hint: "Click the middle of the lit tree." },
  smokeAt: { effect: "smoke", button: "Place chimney", hint: "Click the top of the chimney." },
  curlAt: { effect: "waveSurge", button: "Place hollow", hint: "Click the middle of the hollow under the curling wave." },
  crestAt: { effect: "waveSurge", button: "Place tip", hint: "Click the tip of the wave's lip, where the spray flies off." },
  holeArea: { effect: "jets", button: "Draw hole", hint: "Drag a box right around the black disc, without the glow." },
  radarArea: { effect: "cockpit", button: "Draw radar", hint: "Drag a box around the round radar screen." },
  stormAt: { effect: "cockpit", button: "Place storm", hint: "Click the middle of the storm the lightning is in." },
  globeArea: { effect: "cityLights", button: "Draw planet", hint: "Drag a box right around the planet, without its glow." },
  homeAt: { effect: "cityLights", button: "Place home", hint: "Click where the city lights start." },
  planetBig: { effect: "planetGlow", button: "Draw planet 1", hint: "Drag a box right around the biggest planet." },
  planetMid: { effect: "planetGlow", button: "Draw planet 2", hint: "Drag a box right around the next planet." },
  planetSmall: { effect: "planetGlow", button: "Draw planet 3", hint: "Drag a box right around the smallest planet." },
  crystalAt: { effect: "aurora", button: "Place tip", hint: "Click the tip of the biggest crystal, where the beam starts." },
  visorAt: { effect: "meteors", button: "Place visor", hint: "Click what mirrors the meteors, like a helmet's visor." },
  flareAt: { effect: "flare", button: "Place light", hint: "Click the sun or moon the flare comes from." },
};

/** Effect sliders (0..1): config key, label, and what it does (shown on hover). */
const EFFECTS: { key: EffectKey; label: string; help: string }[] = [
  { key: "sheen", label: "Light sweep", help: "A band of light on near objects that follows the tilt" },
  { key: "light", label: "Tilt light", help: "Surfaces catch a light that swings with the tilt, and highlights slide over shiny ones" },
  { key: "flare", label: "Lens flare", help: "A glow and lens ghosts from the sun or moon (Place light), swinging against the tilt" },
  { key: "glow", label: "Neon glow", help: "Bright neon lights slowly pulse" },
  { key: "flicker", label: "Flicker", help: "Neon signs now and then glitch, warm lamps flicker like flames" },
  { key: "fog", label: "Fog", help: "Haze drifting through the far distance" },
  { key: "drift", label: "Sky drift", help: "The far sky slowly billows: clouds, nebulae" },
  { key: "dust", label: "Floating dust", help: "Soft out-of-focus specks just in front of the scene, moving the most with the tilt" },
  { key: "rain", label: "Rain", help: "Rain streaks, hidden behind near objects" },
  { key: "glass", label: "Rain on glass", help: "Drops run down the glass (Draw glass) and bend the view behind" },
  { key: "surf", label: "Incoming waves", help: "Bands of light roll in over glowing water, far to near" },
  { key: "sparkle", label: "Sparkle", help: "Glints twinkle and drift on glowing water" },
  { key: "ripple", label: "Ripples", help: "Water ripples, and bright reflections on it glitter" },
  { key: "fall", label: "Waterfall", help: "The water in the box (Draw waterfall) falls, with streaks of foam" },
  { key: "spin", label: "Disk spin", help: "The disk (Draw disk) turns, its inner part faster. Higher = faster" },
  { key: "traffic", label: "Sky traffic", help: "Lights of flying cars cross the far city, behind the buildings" },
  { key: "wind", label: "Wind", help: "Hair, cloth, grass or leaves in the box (Draw wind) sway, with gusts" },
  { key: "leaves", label: "Falling leaves", help: "Autumn leaves tumble down at three depths, behind near objects" },
  { key: "petals", label: "Sakura petals", help: "Pink cherry blossom petals drift down at three depths, behind near objects" },
  { key: "snow", label: "Snow", help: "Snow falls at five depths, behind near objects, with big soft flakes in front" },
  { key: "frost", label: "Frost", help: "Frost on the glass (Draw frost). Drag over the wallpaper to wipe it off; it freezes over again" },
  { key: "fireworks", label: "Fireworks", help: "Fireworks in the far sky, behind everything. Tap the wallpaper to set one off, hold for a bigger one" },
  { key: "midnight", label: "Midnight show", help: "Fireworks for the first 5 minutes after midnight" },
  { key: "clock", label: "Clock", help: "Hands with the real time on a blank clock face (Draw clock)" },
  { key: "mist", label: "Mist", help: "Mist rolls over the city (Draw mist). Swipe over the wallpaper to clear it; it closes again" },
  { key: "drone", label: "Drone", help: "Tap the wallpaper to call a drone that sweeps its searchlight. Higher = stronger light" },
  { key: "overcharge", label: "Overcharge", help: "Hold still on the wallpaper: the lights (Draw power) surge. Let go: a blackout, then they come back" },
  { key: "lantern", label: "Lantern", help: "Tap the lantern (Draw lantern) to put it out, tap again to light it. While it burns it stays lit in a blackout" },
  { key: "puddles", label: "Puddles", help: "Touch or drag over the wet ground (Draw puddles): rings spread and bend the reflections" },
  { key: "hover", label: "Hover", help: "The vehicle (Draw car) floats and leans with the tilt. Needs a background layer" },
  { key: "engine", label: "Engine", help: "Tap the vehicle to start its engine, tap again to put it to sleep. Needs Hover" },
  { key: "boost", label: "Boost", help: "Hold still to charge, let go: the city rushes past. Needs Hover" },
  { key: "paint", label: "Paint", help: "Swipe over the vehicle for its next colour. Needs Hover" },
  { key: "tapRipple", label: "Tap ripples", help: "Tap: rings spread over the water and bend the picture" },
  { key: "petalBurst", label: "Petal burst", help: "Tap: a puff of cherry blossom petals" },
  { key: "neonPulse", label: "Neon pulse", help: "Tap: a ring of light spreads and brightens the neon it passes" },
  { key: "sparks", label: "Sparks", help: "Tap: warm glowing sparks scatter and float up" },
  { key: "gravity", label: "Gravity wave", help: "Tap: a wave of bent light runs through space, behind near objects" },
  { key: "steam", label: "Steamed glass", help: "Steam on the glass (Draw steam). Drag to wipe it off; it comes back" },
  { key: "haze", label: "Haze", help: "Haze drifts between the trees (Draw haze). Drag to part it" },
  { key: "trail", label: "Stardust trail", help: "Drag: the finger leaves a trail of glowing stardust" },
  { key: "touchGlow", label: "Finger light", help: "Touch: a light follows the finger and shines on the surfaces around it" },
  { key: "wake", label: "Water wake", help: "Drag: the water follows the finger and ripples around it" },
  { key: "dayNight", label: "Day and night", help: "Swipe down or left for night, up or right for day. For a sunset with its sun at the flare point. Needs a background layer" },
  { key: "timeStop", label: "Stop time", help: "Hold: the snow hangs still; let go: it rushes on and the bell rings (Draw clock). A tap stops it for 3 s. Tap delay offset 0" },
  { key: "skyLanterns", label: "Sky lanterns", help: "Tap: a paper lantern rises from the far shore of the lake (Draw lake). A few always drift. Tap delay offset 0" },
  { key: "starHeart", label: "Heart of stars", help: "Hold: stars join into a heart (Place heart); let go once it is whole. Tap delay offset 0" },
  { key: "villageLights", label: "Village lights", help: "Tap the tree (Place tree): the village lights up from it, house by house. Tap delay offset 0" },
  { key: "countdown", label: "Countdown", help: "Hold: the lights in the power area fill up from the bottom; let go: a volley. Needs Fireworks" },
  { key: "blizzard", label: "Blizzard", help: "Drag: a storm that dies down to a starry sky. Best with a wipe radius of 0.3" },
  { key: "sleigh", label: "Sleigh", help: "Tap the moon (Place light): Santa flies past it. Tap delay offset 0" },
  { key: "smoke", label: "Chimney smoke", help: "Smoke from the chimney (Place chimney), more after a tap on it" },
  { key: "bioTrail", label: "Glowing trail", help: "Drag: the water glows blue where the finger stirs it" },
  { key: "moonGlow", label: "Moon glow", help: "Tap the moon (Place light): it flares, and its light runs over the water and up the wave (Place hollow). Tap delay offset 0" },
  { key: "waveSurge", label: "Wave surge", help: "Hold still: the wave (Place hollow) fills with light; let go: glowing spray flies off its tip (Place tip). Tap delay offset 0" },
  { key: "dolphin", label: "Dolphin", help: "Tap the water: a glowing dolphin leaps out of it. Uses the horizon. Tap delay offset 0" },
  { key: "bloodMoon", label: "Blood moon", help: "Hold the moon (Place light): it and the scene turn red; let go: slowly back over the tap duration. Tap delay offset 0" },
  { key: "starRain", label: "Star rain", help: "Swipe over the sky: stars fall that way and light up the water. Uses the horizon. Tap delay offset 0" },
  { key: "accretion", label: "Living disk", help: "The disk (Draw disk) breathes, and hot clumps go round in it" },
  { key: "infall", label: "Falling asteroid", help: "Tap: an asteroid spirals into the black hole (Draw hole). Tap delay offset 0, wipe width at least 0.065" },
  { key: "jets", label: "Energy jets", help: "Hold: the black hole (Draw hole) pulls the sky in; let go: jets shoot out of its poles. Tap delay offset 0, tap duration 4.5" },
  { key: "cockpit", label: "Cockpit", help: "The console's graphs jump, the radar (Draw radar) sweeps, lightning flashes in the storm (Place storm)" },
  { key: "warp", label: "Warp jump", help: "Tap or hold the console (below the top of Draw power): a jump through space. Tap delay offset 0, tap duration 4.5" },
  { key: "cityLights", label: "City lights", help: "Tap the planet (Draw planet): night falls from Place home and its cities light up. Tap delay offset 0, tap duration 4.5" },
  { key: "nightLights", label: "Night lights", help: "City lights on the planet below the horizon twinkle" },
  { key: "planetGlow", label: "Planet glow", help: "Tap a planet (Draw planet 1, 2, 3): the air around it lights up. Tap below the horizon: its cities do. Tap delay offset 0" },
  { key: "supernova", label: "Supernova", help: "Tap the open sky: a small star explodes. Hold: a supernova. Tap delay offset 0, tap duration 4.5, wipe width at least 0.065" },
  { key: "crystalBreath", label: "Living crystals", help: "Glowing crystals brighten and dim, each in its own time" },
  { key: "crystalPulse", label: "Crystal pulse", help: "Tap: light runs from the finger from crystal to crystal. Tap delay offset 0" },
  { key: "aurora", label: "Aurora", help: "Hold: the crystals charge; let go: a beam (Place tip) opens an aurora above the horizon. Tap delay offset 0, tap duration 5" },
  { key: "ringFlow", label: "Ring flow", help: "A planet's rings go round and glint. Draw disk = their inner edge, then set its angle and the ring size" },
  { key: "ringPulse", label: "Ring pulse", help: "Tap the planet (Draw planet) or its rings: light runs round them. Tap delay offset 0" },
  { key: "meteors", label: "Meteors", help: "Tap the sky: a meteor. Swipe: some, that way. Hold: a shower, mirrored at Place visor. Uses the horizon. Tap delay offset 0" },
  { key: "fireflies", label: "Fireflies", help: "Glowing dots wander and blink, brighter in the shadows" },
  { key: "stars", label: "Stars", help: "Stars in the dark sky twinkle, and a shooting star crosses every 8 s" },
];

/** Settings of the touch channels, shown while an effect uses that channel (null: with Tap ripples). */
const TUNING: {
  key: "tapRippleFlat" | "ringSize" | "wipeDepth" | "wipeRefreezeSec" | "wipeRadius" | "burstDepth" | "burstRiseSec" | "burstLifeSec" | "touchDepth";
  channel: "wipeKeys" | "burstKeys" | "touchKeys" | null;
  label: string; help: string; min: number; max: number; step: number; digits: number;
}[] = [
  { key: "tapRippleFlat", channel: null, label: "Ripple flatness", help: "0 = round rings, 1 = flat, like water seen from low down", min: 0, max: 1, step: 0.05, digits: 2 },
  { key: "ringSize", channel: null, label: "Ring size", help: "Outer edge of a planet's rings, as a multiple of the disk box (their inner edge)", min: 1, max: 4, step: 0.05, digits: 2 },
  { key: "burstDepth", channel: "burstKeys", label: "Tap depth", help: "The layer a tap's effect is on: what's nearer hides it. Leave at 0.02 with Fireworks", min: 0, max: 1, step: 0.01, digits: 2 },
  { key: "burstRiseSec", channel: "burstKeys", label: "Tap delay offset", help: "0 for every tap effect, 0.7 for Fireworks", min: 0, max: 0.7, step: 0.1, digits: 1 },
  { key: "burstLifeSec", channel: "burstKeys", label: "Tap duration", help: "Seconds a tap's effect lasts. Leave at 2.4 with Fireworks", min: 0.5, max: 5, step: 0.1, digits: 1 },
  { key: "wipeDepth", channel: "wipeKeys", label: "Wipe depth", help: "The layer the finger wipes on. Leave at 0.65 with Frost", min: 0, max: 1, step: 0.01, digits: 2 },
  { key: "wipeRefreezeSec", channel: "wipeKeys", label: "Wipe comes back after", help: "Seconds until what was wiped is back, or the trail is gone", min: 1, max: 20, step: 0.5, digits: 1 },
  { key: "wipeRadius", channel: "wipeKeys", label: "Wipe width", help: "Radius of the stroke, as a share of the picture's width", min: 0.02, max: 0.2, step: 0.005, digits: 3 },
  { key: "touchDepth", channel: "touchKeys", label: "Finger depth", help: "The layer the finger's light or wake is on", min: 0, max: 1, step: 0.01, digits: 2 },
];

export default function PreviewClient({
  packs,
  heading = "Depth Wallpaper Preview",
  headerLink,
  onSave,
}: {
  packs: EditorPack[];
  heading?: string;
  /** e.g. a link back to the dashboard, shown next to the heading. */
  headerLink?: React.ReactNode;
  /** Admin: saves the config to the website. Without it, config.json is copied / exported. */
  onSave?: (id: string, config: WallpaperConfig) => Promise<void>;
}) {
  const [motion] = useState(() => new MotionController());
  const { source, requestPermission: requestMotionPermission, touchHandlers } = useMotionInput(motion);
  const [saveState, setSaveState] = useState<{ id: string; status: "saving" | "saved" | "error"; message?: string } | null>(null);
  const [activeId, setActiveId] = useState(packs[0]?.id ?? "");
  const [configs, setConfigs] = useState<Record<string, WallpaperConfig>>({});
  const [defaults, setDefaults] = useState<Record<string, WallpaperConfig>>({});
  const [showDepth, setShowDepth] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [cleanView, setCleanView] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cleanHint, setCleanHint] = useState(false);
  const [replayToken, setReplayToken] = useState(0);
  /** Stress test: tint stretched pixels, and optionally hold the tilt at full left/right. */
  const [stress, setStress] = useState(false);
  const [hold, setHold] = useState<Hold>("live");
  /** Animated effects (ANIMATED) off: frames that don't depend on time. */
  const [noFx, setNoFx] = useState(false);
  /** Added to the real time, to try the midnight show (ms). */
  const [clockShift, setClockShift] = useState(0);
  // Reference frames (fx=0) always show 10:10.
  const clock = useCallback(() => (noFx ? new Date(2026, 0, 1, 10, 10, 0) : new Date(Date.now() + clockShift)), [noFx, clockShift]);
  const testMidnight = () => {
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    setClockShift(midnight.getTime() - 5000 - Date.now());
  };
  /** Use the pack's background layer, when it has one (off: compare with the stretched gaps). */
  const [useBg, setUseBg] = useState(true);
  /** Play the pack's video loop, when it has one (off: the still image). */
  const [useLoop, setUseLoop] = useState(true);
  /** Screen shape the wallpaper is framed for (desktop only: a phone uses its own screen). */
  const [deviceId, setDeviceId] = useState<DeviceId>("9x20");
  const [lockOverlay, setLockOverlay] = useState(false);
  const [showSafeZone, setShowSafeZone] = useState(false);
  /** What dragging on the crop map does: move the focus point, or draw the subject box. */
  const [mapMode, setMapMode] = useState<MapMode>("focus");
  /** The wallpaper area's real width / height, for the crop map. */
  const frameRef = useRef<HTMLDivElement>(null);
  const [screenAspect, setScreenAspect] = useState(1080 / 2400);
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => el.clientHeight && setScreenAspect(el.clientWidth / el.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);
  const device = DEVICES.find((d) => d.id === deviceId) ?? DEVICES[0];

  // Links can open a pack on a screen shape: /preview?pack=water-wave&screen=9x21&safe=1
  // Also: tilt=center|left|right holds the tilt, stress=1, lock=1, fx=0 (animated effects off),
  // midnight=1 (the clock starts 5 s before midnight), bg=0 (no background layer), loop=0 (the still, not the video loop), clean=1 (no UI: used to render the reference frames for Android).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const pack = q.get("pack");
    const screen = q.get("screen");
    queueMicrotask(() => {
      if (pack && packs.some((p) => p.id === pack)) setActiveId(pack);
      if (screen && DEVICES.some((d) => d.id === screen)) setDeviceId(screen as DeviceId);
      if (q.get("safe") === "1") setShowSafeZone(true);
      if (q.get("lock") === "1") setLockOverlay(true);
      if (q.get("stress") === "1") setStress(true);
      const tilt = q.get("tilt");
      if (tilt === "left" || tilt === "right" || tilt === "center") setHold(tilt);
      if (q.get("fx") === "0") setNoFx(true);
      if (q.get("midnight") === "1") testMidnight();
      if (q.get("bg") === "0") setUseBg(false);
      if (q.get("loop") === "0") setUseLoop(false);
      if (q.get("clean") === "1") setCleanView(true);
    });
  }, [packs]);

  const active = packs.find((p) => p.id === activeId) ?? packs[0];
  const stored = active ? configs[active.id] : undefined;
  // Over the defaults again: state kept from before a key was added (Fast Refresh) lacks it.
  const config = useMemo(() => ({ ...DEFAULT_CONFIG, ...stored }), [stored]);
  const files = active ? filesOf(active) : null;
  const packBg = active ? bgOf(active) : null;
  const bgUrl = useBg ? packBg : null;
  const hasBg = bgUrl != null;
  const packLoop = active ? loopOf(active) : null;
  const depthSamples = useDepthSamples(files?.depth);
  // Stress test numbers from the depth map (lib/stretch.ts).
  const grid = useMemo(() => depthSamples && depthGrid(depthSamples.data, depthSamples.w, depthSamples.h), [depthSamples]);
  const stretched = useMemo(
    () => grid && stretchShare(grid, config.movement, config.vertical, hasBg),
    [grid, config.movement, config.vertical, hasBg],
  );
  const safeMove = useMemo(() => grid && safeMovement(grid, config.vertical, undefined, hasBg), [grid, config.vertical, hasBg]);

  // ---- Load each pack's config.json the first time it's shown ----
  useEffect(() => {
    if (!active || configs[active.id]) return;
    const id = active.id;
    if (active.config) {
      const c = { ...DEFAULT_CONFIG, ...active.config };
      queueMicrotask(() => {
        setDefaults((d) => ({ ...d, [id]: c }));
        setConfigs((all) => (all[id] ? all : { ...all, [id]: c }));
      });
      return;
    }
    fetch(packFiles(id).config)
      .then((r) => (r.ok ? r.json() : DEFAULT_CONFIG))
      .catch(() => DEFAULT_CONFIG)
      .then((loaded: Partial<WallpaperConfig>) => {
        const c = { ...DEFAULT_CONFIG, ...loaded };
        setDefaults((d) => ({ ...d, [id]: c }));
        setConfigs((all) => (all[id] ? all : { ...all, [id]: c }));
      });
  }, [active, configs]);

  const updateConfig = (patch: Partial<WallpaperConfig>) => {
    if (!active) return;
    setConfigs((all) => ({ ...all, [active.id]: { ...config, ...patch } }));
  };

  // ---- Export ----
  const exportJson = toExportJson(config);
  /** Same JSON on fewer lines, for display only (Copy/Export use the formatted one). */
  const compactJson = JSON.stringify(JSON.parse(exportJson)).replace(/,"/g, ', "').replace(/":/g, '": ');
  const copyConfig = async () => {
    try {
      await navigator.clipboard.writeText(exportJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt("Copy the config:", exportJson);
    }
  };
  const downloadConfig = () => {
    const url = URL.createObjectURL(new Blob([exportJson + "\n"], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "config.json" });
    a.click();
    URL.revokeObjectURL(url);
  };
  /** Admin: saves the rounded config (the same numbers Export would write). */
  const saveConfig = async () => {
    if (!onSave || !active) return;
    const id = active.id;
    const saved = { ...DEFAULT_CONFIG, ...(JSON.parse(exportJson) as Partial<WallpaperConfig>) };
    setSaveState({ id, status: "saving" });
    try {
      await onSave(id, saved);
      setDefaults((d) => ({ ...d, [id]: saved }));
      setSaveState({ id, status: "saved" });
      setTimeout(() => setSaveState((s) => (s?.id === id && s.status === "saved" ? null : s)), 2000);
    } catch (e) {
      setSaveState({ id, status: "error", message: e instanceof Error ? e.message : "Could not save." });
    }
  };

  const enterCleanView = () => {
    setCleanView(true);
    setPanelOpen(false);
    setCleanHint(true);
    setTimeout(() => setCleanHint(false), 2000);
  };

  const step = (dir: 1 | -1) => {
    const i = packs.findIndex((p) => p.id === active?.id);
    setActiveId(packs[(i + dir + packs.length) % packs.length].id);
  };

  if (!active || !files) {
    return (
      <main className="grid h-dvh place-items-center bg-neutral-950 p-6 text-center text-white/70">
        No wallpaper packs yet. Add images to /images and run <code>npm run depth</code>.
      </main>
    );
  }

  const edges = edgeCheck(config);
  const touchable = hasTouch(config);
  const imageAspect = active.width / active.height;
  const crop = cropWindow(screenAspect, imageAspect, config);
  const zone = safeZone(imageAspect, config);
  const [sx0, sy0, sx1, sy1] = config.subject;
  const subjectRect: Rect = { x: sx0, y: sy0, w: sx1 - sx0, h: sy1 - sy0 };
  /** Effect areas on the crop map: those of the effects that are on, and the one being placed. */
  const places: MapPlace[] = (Object.keys(PLACES) as PlaceKey[])
    .filter((key) => config[PLACES[key].effect] > 0 || mapMode === key)
    .map((key) => ({ key, value: config[key], angle: key === "spinArea" ? config.spinAngle : 0 }));
  const safeReport = depthSamples && checkSafeZone(depthSamples.data, depthSamples.w, depthSamples.h, zone);
  /** The safe zone on this screen at rest, as fractions of the wallpaper area. */
  const zoneOnScreen: Rect = {
    x: (zone.x - crop.view.x) / crop.view.w,
    y: (zone.y - crop.view.y) / crop.view.h,
    w: zone.w / crop.view.w,
    h: zone.h / crop.view.h,
  };
  const isDefault = defaults[active.id] && toExportJson(defaults[active.id]) === exportJson;

  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden bg-neutral-950 text-white md:flex-row md:items-center md:justify-center md:gap-6 md:p-6 lg:gap-10 2xl:gap-16">
      {/* ---------- Wallpaper ---------- */}
      <div
        ref={frameRef}
        style={{ "--frame": `${device.w} / ${device.h}` } as React.CSSProperties}
        className="@container relative flex-1 touch-none select-none md:aspect-(--frame) md:h-full md:max-w-full md:max-h-225 md:flex-none 2xl:max-h-300 md:overflow-hidden md:rounded-4xl md:ring-1 md:ring-white/10"
        {...touchHandlers}
        // A single tap wipes frost or sets off a firework on the wallpapers that have them.
        onClick={() => cleanView && !touchable && setCleanView(false)}
        onDoubleClick={() => cleanView && setCleanView(false)}
      >
        <DepthViewer
          className="absolute inset-0"
          imageUrl={files.image}
          depthUrl={files.depth}
          bgUrl={bgUrl}
          loopUrl={useLoop ? packLoop : null}
          imageAspect={imageAspect}
          config={noFx ? { ...config, ...ANIMATED_OFF } : config}
          motion={motion}
          showDepth={showDepth}
          stress={stress}
          tiltOverride={HOLDS[hold]}
          clock={clock}
          replayToken={replayToken}
        />

        {showSafeZone && (
          <div
            className="pointer-events-none absolute border-2 border-dashed border-emerald-400/90 shadow-[0_0_0_9999px_rgb(0_0_0_/_0.35)]"
            style={{
              left: `${zoneOnScreen.x * 100}%`,
              top: `${zoneOnScreen.y * 100}%`,
              width: `${zoneOnScreen.w * 100}%`,
              height: `${zoneOnScreen.h * 100}%`,
            }}
          />
        )}
        {lockOverlay && <LockScreenOverlay />}

        {cleanView && cleanHint && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 grid place-items-center">
            <span className="rounded-full bg-black/60 px-4 py-2 text-sm text-white/90 backdrop-blur">
              {touchable ? "Double-tap" : "Tap"} the wallpaper to show controls
            </span>
          </div>
        )}

        {!cleanView && (
          <>
            <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 bg-linear-to-b from-black/60 to-transparent p-4 pt-[max(1rem,env(safe-area-inset-top))]">
              <MotionBadge source={source} />
              {source === "needs-permission" && (
                <button
                  onClick={requestMotionPermission}
                  className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-black"
                >
                  Enable motion
                </button>
              )}
            </div>

            {/* Mobile bottom bar */}
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-linear-to-t from-black/70 to-transparent p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden">
              <IconButton label="Previous wallpaper" onClick={() => step(-1)}>‹</IconButton>
              <span className="min-w-0 flex-1 truncate text-center text-sm font-medium">{active.title}</span>
              <IconButton label="Next wallpaper" onClick={() => step(1)}>›</IconButton>
              <button
                onClick={() => setPanelOpen(true)}
                className="rounded-full bg-white/15 px-4 py-2 text-sm font-medium backdrop-blur"
              >
                Controls
              </button>
            </div>
          </>
        )}
      </div>

      {/* ---------- Controls: bottom sheet on mobile, sidebar on desktop ---------- */}
      {panelOpen && !cleanView && (
        <div className="fixed inset-0 z-10 bg-black/30 md:hidden" onClick={() => setPanelOpen(false)} />
      )}
      {/* Mobile: the sheet itself scrolls. md+: as tall as its content, at most the screen
          height (then the content scrolls inside). xl+: two columns, so it rarely needs to scroll. */}
      <aside
        className={`fixed inset-x-0 bottom-0 z-20 max-h-[72dvh] overflow-y-auto rounded-t-2xl bg-neutral-900/95 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] backdrop-blur transition-transform duration-300 md:static md:z-auto md:flex md:max-h-full md:w-80 md:shrink-0 md:translate-y-0 md:flex-col md:overflow-hidden md:rounded-2xl md:bg-neutral-900 md:p-0 lg:w-96 xl:w-176 2xl:w-240 ${
          panelOpen && !cleanView ? "translate-y-0" : "translate-y-full"
        } ${cleanView ? "md:hidden" : ""}`}
      >
        <div className="mb-4 flex shrink-0 items-center justify-between md:mb-0 md:border-b md:border-white/10 md:px-6 md:py-4">
          <div className="flex min-w-0 items-center gap-3">
            {headerLink}
            <h1 className="truncate text-base font-semibold">{heading}</h1>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={enterCleanView}
              title="Hide all controls for screen recording. Tap the wallpaper to bring them back."
              className="text-sm text-white/60 hover:text-white"
            >
              Clean view
            </button>
            <button onClick={() => setPanelOpen(false)} className="text-sm text-white/60 md:hidden">
              Close
            </button>
          </div>
        </div>

        <div className="md:min-h-0 md:flex-1 md:overflow-y-auto md:px-6 md:pt-5 md:pb-6 xl:pt-4 xl:pb-4">
          {/* Fixed columns: 2xl = Wallpaper | Settings | Effects + config. xl = Wallpaper + Settings | Effects + config. */}
          <div className="xl:grid xl:grid-cols-2 xl:items-start xl:gap-x-10 2xl:grid-cols-3">
            <div className="xl:col-start-1 xl:row-start-1">
            <Section title="Wallpaper">
              <div className="flex flex-wrap gap-2 p-0.5">
                {packs.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setActiveId(p.id)}
                    title={p.title}
                    className={`relative aspect-9/16 w-12 shrink-0 overflow-hidden rounded-lg ring-2 transition ${
                      p.id === active.id ? "ring-white" : "ring-transparent opacity-60 hover:opacity-100"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- tiny static thumbs, no optimisation needed */}
                    <img src={filesOf(p).thumb} alt={p.title} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-white/50">{active.title}</p>
            </Section>

            <Section title="Framing">
              <label className="mb-3 hidden text-sm md:block">
                <span className="mb-1 block">Screen</span>
                <select
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value as DeviceId)}
                  className="w-full rounded-lg bg-white/10 px-2 py-1.5 text-sm"
                >
                  {DEVICES.map((d) => (
                    <option key={d.id} value={d.id} className="bg-neutral-900">
                      {d.label} · {d.w}×{d.h}
                    </option>
                  ))}
                </select>
              </label>
              <p className="mb-3 text-xs text-white/50 md:hidden">Framed for this phone&apos;s screen.</p>
              <div className="flex gap-4">
                <CropMap
                  thumbUrl={files.thumb}
                  imageAspect={imageAspect}
                  crop={crop}
                  zone={zone}
                  subject={config.fit === "smart" ? subjectRect : null}
                  depth={depthSamples}
                  focus={{ x: config.focusX, y: config.focusY }}
                  mode={mapMode}
                  places={places}
                  onFocus={(focusX, focusY) => updateConfig({ focusX, focusY })}
                  onSubject={(subject) => {
                    updateConfig({ subject });
                    setMapMode("focus");
                  }}
                  onPlace={(key, value) => updateConfig({ [key]: value })}
                  onPlaced={() => setMapMode("focus")}
                />
                <div className="min-w-0 flex-1 text-xs text-white/60">
                  <p>
                    Visible: <span className="font-mono text-white/90">{Math.round(Math.min(1, crop.view.w) * 100)}%</span> of the width,{" "}
                    <span className="font-mono text-white/90">{Math.round(Math.min(1, crop.view.h) * 100)}%</span> of the height.
                  </p>
                  {crop.zoomOut > 1.001 && (
                    <p className="mt-2 text-violet-300">
                      Zoomed out {Math.round((crop.zoomOut - 1) * 100)}% to keep the subject on screen. The edges show a
                      blurred fill.
                    </p>
                  )}
                  <p className="mt-2">
                    Bright = on screen at rest. Yellow dashes = can come into view at full tilt.{" "}
                    <span className="text-emerald-300">Green = safe zone</span>: visible on every phone (16:9 to 21:9),
                    even at full tilt. <span className="text-red-300">Red</span> = detected subject outside it.
                    {config.fit === "smart" && <span className="text-violet-300"> Violet = subject, never cut off.</span>}
                  </p>
                  {safeReport && <SafeZoneSummary report={safeReport} />}
                  <p className="mt-2">
                    {mapMode === "subject"
                      ? "Drag a box on the map around everything that must stay on screen."
                      : mapMode !== "focus"
                        ? PLACES[mapMode].hint
                        : "Click or drag on the map to centre the crop on the subject."}
                  </p>
                  {crop.clamped && (
                    <p className="mt-2 text-amber-200/90">
                      The focus point is near the edge, so the crop stops where the tilt would run off the image.
                    </p>
                  )}
                  <button
                    onClick={() => updateConfig({ focusX: 0.5, focusY: 0.5 })}
                    disabled={config.focusX === 0.5 && config.focusY === 0.5}
                    className="mt-2 underline hover:text-white disabled:no-underline disabled:opacity-40"
                  >
                    Centre
                  </button>
                </div>
              </div>
              <label className="mt-3 block text-sm">
                <span className="mb-1 block">Fit</span>
                <select
                  value={config.fit}
                  onChange={(e) => updateConfig({ fit: e.target.value as WallpaperConfig["fit"] })}
                  className="w-full rounded-lg bg-white/10 px-2 py-1.5 text-sm"
                >
                  <option value="smart" className="bg-neutral-900">
                    Smart: never cut the subject
                  </option>
                  <option value="cover" className="bg-neutral-900">
                    Cover: always fill the screen
                  </option>
                </select>
              </label>
              {config.fit === "smart" && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <PanelButton
                    onClick={() => depthSamples && updateConfig({ subject: detectSubject(depthSamples.data, depthSamples.w, depthSamples.h) })}
                    disabled={!depthSamples}
                  >
                    Detect subject
                  </PanelButton>
                  <PanelButton onClick={() => setMapMode(mapMode === "subject" ? "focus" : "subject")}>
                    {mapMode === "subject" ? "Cancel drawing" : "Draw subject"}
                  </PanelButton>
                  <PanelButton onClick={() => updateConfig({ subject: [0, 0, 1, 1] })}>Whole image</PanelButton>
                </div>
              )}
              <div className="mt-3">
                <Toggle label="Safe zone on wallpaper" checked={showSafeZone} onChange={setShowSafeZone} />
                <Toggle label="Lock screen overlay" checked={lockOverlay} onChange={setLockOverlay} />
              </div>
            </Section>

            </div>
            <div className="xl:col-start-1 xl:row-start-2 2xl:col-start-2 2xl:row-start-1">
            <Section title="Settings">
              <Slider
                label="Movement"
                value={config.movement}
                min={0}
                max={0.16}
                step={0.001}
                digits={3}
                onChange={(movement) => updateConfig({ movement })}
              />
              <Slider
                label="Zoom"
                value={config.zoom}
                min={1}
                max={1.3}
                step={0.005}
                digits={3}
                onChange={(zoom) => updateConfig({ zoom })}
              />
              <Slider
                label="Smoothing"
                hint="lower = smoother"
                value={config.smoothing}
                min={0.01}
                max={0.5}
                step={0.01}
                digits={2}
                onChange={(smoothing) => updateConfig({ smoothing })}
              />
              <Slider
                label="Spring"
                hint="0 = off"
                title="Momentum: the picture swings a little past where the tilt stops and settles back. Higher = bouncier"
                value={config.spring}
                min={0}
                max={1}
                step={0.05}
                digits={2}
                onChange={(spring) => updateConfig({ spring })}
              />
              <Slider
                label="Up/down tilt"
                hint="0 = left/right only"
                value={config.vertical}
                min={0}
                max={1}
                step={0.05}
                digits={2}
                onChange={(vertical) => updateConfig({ vertical })}
              />
              <Slider
                label="Sensitivity"
                hint={`full effect at ${(TILT_RANGE_DEG / config.sensitivity).toFixed(1)}° tilt`}
                value={config.sensitivity}
                min={0.5}
                max={3}
                step={0.1}
                digits={1}
                onChange={(sensitivity) => updateConfig({ sensitivity })}
              />
              <Slider
                label="Focus depth"
                hint="stays still"
                title="The depth that stays still while the rest moves around it: set it to the subject's grey level in the depth map (0 = far, 1 = near). Away from 0.5 needs more Zoom."
                value={config.focusDepth}
                min={0}
                max={1}
                step={0.01}
                digits={2}
                onChange={(focusDepth) => updateConfig({ focusDepth })}
              />
              <Slider
                label="Depth blur"
                hint="0 = off"
                title="Depth of field: what's nearer or farther than Focus depth goes soft, like a camera focused on the subject"
                value={config.dof}
                min={0}
                max={1}
                step={0.05}
                digits={2}
                onChange={(dof) => updateConfig({ dof })}
              />
              <Toggle label="Auto-sway" checked={config.autoSway} onChange={(autoSway) => updateConfig({ autoSway })} />
              <Toggle label="Show depth map" checked={showDepth} onChange={setShowDepth} />
              <div className="mt-3">
                <Slider
                  label="Unlock zoom"
                  hint="on appear"
                  value={config.unlockZoom}
                  min={0}
                  max={0.3}
                  step={0.01}
                  digits={2}
                  onChange={(unlockZoom) => updateConfig({ unlockZoom })}
                />
                <button
                  onClick={() => setReplayToken((t) => t + 1)}
                  className="-mt-1 text-xs text-white/60 underline hover:text-white"
                >
                  Replay unlock
                </button>
              </div>
              {!edges.ok && (
                <p className="mt-2 rounded-lg bg-amber-500/15 p-2 text-xs text-amber-200">
                  Edges may show stretched pixels: raise Zoom to at least{" "}
                  {(1 / (1 - 2 * edges.maxShift)).toFixed(3)} or lower Movement.
                </p>
              )}
            </Section>

            <Section title="Stress test">
              <Toggle label="Show stretched pixels (red)" checked={stress} onChange={setStress} />
              {packBg ? (
                <Toggle label="Background layer (fills the gaps)" checked={useBg} onChange={setUseBg} />
              ) : (
                <p className="mb-2 text-xs text-white/50">
                  No background layer: <span className="font-mono">npm run bg</span> paints one, so tilting can go further.
                </p>
              )}
              <div className="mb-2 flex gap-2">
                {(["live", "center", "left", "right"] as const).map((h) => (
                  <PanelButton key={h} onClick={() => setHold(h)} active={hold === h}>
                    {{ live: "Live", center: "Centre", left: "Full left", right: "Full right" }[h]}
                  </PanelButton>
                ))}
              </div>
              {stretched != null && safeMove != null && (
                <div className="text-xs text-white/60">
                  <p className={stretched > SAFE_STRETCH_SHARE ? "text-red-300" : "text-emerald-300"}>
                    Stretched at full tilt: {(stretched * 100).toFixed(1)}% of the image (safe: up to{" "}
                    {SAFE_STRETCH_SHARE * 100}%).
                  </p>
                  <p className="mt-1">
                    Safe Movement for this wallpaper: up to <span className="font-mono text-white/90">{safeMove.toFixed(3)}</span>.
                  </p>
                  {Math.abs(safeMove - config.movement) > 0.0005 && (
                    <button
                      onClick={() =>
                        updateConfig({ movement: safeMove, zoom: Math.max(config.zoom, minZoom(safeMove, config.focusDepth)) })
                      }
                      className="mt-1 underline hover:text-white"
                    >
                      Use {safeMove.toFixed(3)}
                      {minZoom(safeMove, config.focusDepth) > config.zoom
                        ? ` (and Zoom ${minZoom(safeMove, config.focusDepth).toFixed(3)})`
                        : ""}
                    </button>
                  )}
                </div>
              )}
            </Section>
            </div>
            <div className="xl:col-start-2 xl:row-span-2 xl:row-start-1 2xl:col-start-3 2xl:row-span-1">
            <Section title="Effects">
              {packLoop && <Toggle label="Video loop (loop.mp4)" checked={useLoop} onChange={setUseLoop} />}
              <div className="grid grid-cols-2 gap-x-4">
                {EFFECTS.map((fx) => (
                  <Slider
                    key={fx.key}
                    label={fx.label}
                    title={fx.help}
                    value={config[fx.key]}
                    min={0}
                    max={1}
                    step={0.05}
                    digits={2}
                    onChange={(v) => updateConfig({ [fx.key]: v })}
                  />
                ))}
              </div>
              {config.spin > 0 && (
                <Slider
                  label="Disk angle"
                  hint="+ = clockwise"
                  title="Turns the spin disk to match the one in the picture"
                  value={config.spinAngle}
                  min={-90}
                  max={90}
                  step={1}
                  digits={0}
                  onChange={(spinAngle) => updateConfig({ spinAngle })}
                />
              )}
              {config.snow > 0 && (
                <Slider
                  label="Snow in front"
                  hint="1 = in front of all"
                  title="Depth of the nearest flakes. Lower it below a window frame's grey level in the depth map to keep the snow outside"
                  value={config.snowFront}
                  min={0.1}
                  max={1}
                  step={0.05}
                  digits={2}
                  onChange={(snowFront) => updateConfig({ snowFront })}
                />
              )}
              {TUNING.filter((t) => t.key === "ringSize" ? config.ringFlow + config.ringPulse > 0 : t.channel === null ? config.tapRipple > 0 : uses(config, t.channel)).map((t) => (
                <Slider
                  key={t.key}
                  label={t.label}
                  hint=""
                  title={t.help}
                  value={config[t.key]}
                  min={t.min}
                  max={t.max}
                  step={t.step}
                  digits={t.digits}
                  onChange={(v) => updateConfig({ [t.key]: v })}
                />
              ))}
              {config.midnight > 0 && (
                <div className="mb-3">
                  <PanelButton onClick={() => (clockShift ? setClockShift(0) : testMidnight())}>
                    {clockShift ? "Back to real time" : "Test midnight"}
                  </PanelButton>
                </div>
              )}
              {(Object.keys(PLACES) as PlaceKey[]).some((key) => config[PLACES[key].effect] > 0) && (
                <div className="mb-3">
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(PLACES) as PlaceKey[])
                      .filter((key) => config[PLACES[key].effect] > 0)
                      .map((key) => (
                        <PanelButton key={key} active={mapMode === key} onClick={() => setMapMode(mapMode === key ? "focus" : key)}>
                          {mapMode === key ? "Cancel" : PLACES[key].button}
                        </PanelButton>
                      ))}
                  </div>
                  <p className="mt-1.5 text-xs text-white/50">
                    {mapMode !== "focus" && mapMode !== "subject" ? PLACES[mapMode].hint + " On the map under Framing." : "Blue on the map under Framing = where these happen."}
                  </p>
                </div>
              )}
              <p className="text-xs text-white/40" title="All but Light sweep, Tilt light and Lens flare animate all the time, so they use more battery on a phone.">
                0 = off.
              </p>
            </Section>

            <Section title="config.json">
              <div className="flex flex-wrap gap-2">
                {onSave && (
                  <button
                    onClick={saveConfig}
                    disabled={isDefault || saveState?.status === "saving"}
                    className="rounded-lg bg-linear-to-r from-sky-400 via-blue-500 to-fuchsia-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    {saveState?.id === active.id && saveState.status === "saving" ? "Saving..." : "Save to website"}
                  </button>
                )}
                <PanelButton onClick={copyConfig}>{copied ? "Copied!" : "Copy"}</PanelButton>
                <PanelButton onClick={downloadConfig}>Export config</PanelButton>
                <PanelButton
                  onClick={() => defaults[active.id] && updateConfig(defaults[active.id])}
                  disabled={isDefault}
                >
                  Reset
                </PanelButton>
              </div>
              {onSave && saveState?.id === active.id && saveState.status !== "saving" && (
                <p className={`mt-2 text-xs ${saveState.status === "saved" ? "text-emerald-300" : "text-red-300"}`}>
                  {saveState.status === "saved" ? "Saved. The website shows it now." : saveState.message}
                </p>
              )}
              {onSave && !isDefault && saveState?.status !== "saving" && (
                <p className="mt-2 text-xs text-amber-200/90">Unsaved changes.</p>
              )}
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer text-white/60 hover:text-white">Show JSON</summary>
                <pre className="mt-2 rounded-lg bg-black/50 p-3 font-mono leading-relaxed break-words whitespace-pre-wrap text-emerald-300">
                  {compactJson}
                </pre>
              </details>
            </Section>

            <Section title="Pack files">
              <div className="flex flex-wrap gap-3 text-xs">
                <a className="underline text-white/70 hover:text-white" href={files.image} download={`${active.id}-image.webp`}>image.webp</a>
                <a className="underline text-white/70 hover:text-white" href={files.depth} download={`${active.id}-depth.png`}>depth.png</a>
                {!active.files && (
                  <a className="underline text-white/70 hover:text-white" href={packFiles(active.id).config} download={`${active.id}-config.json`}>
                    config.json (saved)
                  </a>
                )}
              </div>
            </Section>
            </div>
          </div>
        </div>
      </aside>
    </main>
  );
}

// ---------- small UI pieces ----------

/**
 * The whole image, with the part the screen shows at rest left bright and the part that can
 * come into view at full tilt outlined. With smart fit the map also shows the blurred area past
 * the image edges. Click or drag to move the focus point, or in "subject" mode drag a box.
 */
function CropMap(props: {
  thumbUrl: string;
  imageAspect: number;
  crop: ReturnType<typeof cropWindow>;
  zone: Rect;
  subject: Rect | null;
  depth: DepthSamples | null;
  focus: { x: number; y: number };
  mode: MapMode;
  places: MapPlace[];
  onFocus: (x: number, y: number) => void;
  onSubject: (box: [number, number, number, number]) => void;
  /** An effect's area (a box) or point (the flare's light), while placing it. */
  onPlace: (key: PlaceKey, value: [number, number, number, number] | [number, number]) => void;
  /** The pointer was let go after placing. */
  onPlaced: () => void;
}) {
  const { view, reach, center } = props.crop;
  const { zone, depth, subject } = props;
  /** Subject box being dragged, in image UV. */
  const [drawing, setDrawing] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  // The map covers the image and anything past it that can be on screen.
  const b = {
    x: Math.min(0, reach.x),
    y: Math.min(0, reach.y),
    x1: Math.max(1, reach.x + reach.w),
    y1: Math.max(1, reach.y + reach.h),
  };
  const bounds: Rect = { x: b.x, y: b.y, w: b.x1 - b.x, h: b.y1 - b.y };
  const imageBox = {
    left: `${(-bounds.x / bounds.w) * 100}%`,
    top: `${(-bounds.y / bounds.h) * 100}%`,
    width: `${100 / bounds.w}%`,
    height: `${100 / bounds.h}%`,
  };
  const pos = (x: number, y: number) => ({ x: (x - bounds.x) / bounds.w, y: (y - bounds.y) / bounds.h });

  // Red where the depth map's subject (findSubject) is outside the safe zone.
  const maskRef = useRef<HTMLCanvasElement>(null);
  const found = useMemo(() => depth && findSubject(depth.data, depth.w, depth.h), [depth]);
  useEffect(() => {
    const ctx = maskRef.current?.getContext("2d");
    if (!ctx || !found) return;
    const { sw: w, sh: h, mask } = found;
    const out = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const fy = (y + 0.5) / h;
      for (let x = 0; x < w; x++) {
        const fx = (x + 0.5) / w;
        const inside = fx >= zone.x && fx <= zone.x + zone.w && fy >= zone.y && fy <= zone.y + zone.h;
        if (inside || !mask[y * w + x]) continue;
        const i = (y * w + x) * 4;
        out.data[i] = 255;
        out.data[i + 1] = 40;
        out.data[i + 2] = 40;
        out.data[i + 3] = 170;
      }
    }
    ctx.putImageData(out, 0, 0);
  }, [found, zone.x, zone.y, zone.w, zone.h]);

  /** Pointer position in image UV (0..1 inside the image). */
  const uvAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const c = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
    return {
      x: c(bounds.x + ((e.clientX - r.left) / r.width) * bounds.w),
      y: c(bounds.y + ((e.clientY - r.top) / r.height) * bounds.h),
    };
  };
  const { mode } = props;
  const drawsBox = mode !== "focus" && !isPoint(mode);
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = uvAt(e);
    if (drawsBox) setDrawing({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
    else if (isPoint(mode)) props.onPlace(mode, [p.x, p.y]);
    else props.onFocus(p.x, p.y);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.buttons) return;
    const p = uvAt(e);
    if (drawsBox) setDrawing((d) => d && { ...d, x1: p.x, y1: p.y });
    else if (isPoint(mode)) props.onPlace(mode, [p.x, p.y]);
    else props.onFocus(p.x, p.y);
  };
  const onUp = () => {
    if (isPoint(mode)) props.onPlaced();
    if (!drawing) return;
    const box: [number, number, number, number] = [
      Math.min(drawing.x0, drawing.x1),
      Math.min(drawing.y0, drawing.y1),
      Math.max(drawing.x0, drawing.x1),
      Math.max(drawing.y0, drawing.y1),
    ];
    setDrawing(null);
    if (box[2] - box[0] <= 0.02 || box[3] - box[1] <= 0.02) return;
    if (mode === "subject") props.onSubject(box);
    else if (mode !== "focus" && !isPoint(mode)) {
      props.onPlace(mode, box);
      props.onPlaced();
    }
  };
  const drawn: Rect | null = drawing && {
    x: Math.min(drawing.x0, drawing.x1),
    y: Math.min(drawing.y0, drawing.y1),
    w: Math.abs(drawing.x1 - drawing.x0),
    h: Math.abs(drawing.y1 - drawing.y0),
  };
  const shownSubject: Rect | null = mode === "subject" && drawn ? drawn : subject;
  /** The image's height in units of its width, to draw the disk round on screen. */
  const tall = 1 / props.imageAspect;

  const centerAt = pos(center.x, center.y);
  const focusAt = pos(props.focus.x, props.focus.y);
  return (
    <div
      className="relative w-28 shrink-0 cursor-crosshair touch-none overflow-hidden rounded-lg bg-neutral-800 ring-1 ring-white/15"
      style={{ aspectRatio: (bounds.w * props.imageAspect) / bounds.h }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => setDrawing(null)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static thumb */}
      <img src={props.thumbUrl} alt="" draggable={false} className="absolute max-w-none" style={imageBox} />
      {found && <canvas ref={maskRef} width={found.sw} height={found.sh} className="absolute" style={imageBox} />}
      <svg
        viewBox={`${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <path
          fillRule="evenodd"
          fill="rgb(0 0 0 / 0.6)"
          d={`M${bounds.x} ${bounds.y}h${bounds.w}v${bounds.h}h${-bounds.w}Z M${view.x} ${view.y}h${view.w}v${view.h}h${-view.w}Z`}
        />
        {/* Past the image edge: the blurred fill. */}
        <path
          fillRule="evenodd"
          fill="rgb(255 255 255 / 0.08)"
          d={`M${view.x} ${view.y}h${view.w}v${view.h}h${-view.w}Z M0 0h1v1h-1Z`}
        />
        <rect {...rectAttrs(view)} fill="none" stroke="white" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        <rect {...rectAttrs(zone)} fill="none" stroke="rgb(52 211 153)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        {shownSubject && (
          <rect
            {...rectAttrs(shownSubject)}
            fill="rgb(167 139 250 / 0.12)"
            stroke="rgb(167 139 250)"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        )}
        <rect
          {...rectAttrs(reach)}
          fill="none"
          stroke="rgb(253 230 138)"
          strokeWidth={1}
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />
        {/* Effect areas (sky blue): the disk as it turns, the waterfall, glass and wind boxes. */}
        {props.places.map(({ key, value, angle }) => {
          if (isPoint(key)) return null;
          const [x0, y0, x1, y1] = drawn && mode === key ? [drawn.x, drawn.y, drawn.x + drawn.w, drawn.y + drawn.h] : value;
          const style = { fill: "rgb(56 189 248 / 0.12)", stroke: "rgb(56 189 248)", strokeWidth: 1.5, vectorEffect: "non-scaling-stroke" as const };
          if (key !== "spinArea") return <rect key={key} x={x0} y={y0} width={x1 - x0} height={y1 - y0} {...style} />;
          return <path key={key} d={diskPath(x0, y0, x1, y1, angle, tall)} {...style} />;
        })}
        {drawn && mode !== "subject" && mode !== "spinArea" && <rect {...rectAttrs(drawn)} fill="none" stroke="rgb(56 189 248)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
      </svg>
      {/* Where the crop is centred, and the requested focus point if it had to be clamped. */}
      <Dot x={centerAt.x} y={centerAt.y} className="bg-white" />
      {props.crop.clamped && <Dot x={focusAt.x} y={focusAt.y} className="bg-amber-300/80" />}
      {props.places
        .filter((p) => isPoint(p.key))
        .map(({ key, value: [x, y] }) => {
          const at = pos(x, y);
          return <Dot key={key} x={at.x} y={at.y} className="bg-sky-300" />;
        })}
    </div>
  );
}

/** One line on how much of the near objects the safe zone leaves out, per side. */
function SafeZoneSummary({ report }: { report: ReturnType<typeof checkSafeZone> }) {
  const sides = Object.entries(report.sides)
    .filter(([, share]) => share > 0.01)
    .sort((a, b) => b[1] - a[1]);
  if (!report.subject) return null;
  if (!sides.length) return <p className="mt-2 text-emerald-300">The detected subject is inside the safe zone.</p>;
  return (
    <p className="mt-2 text-red-300">
      Detected subject outside the safe zone:{" "}
      {sides.map(([side, share]) => `${side} ${Math.round(share * 100)}%`).join(", ")}.
    </p>
  );
}

const rectAttrs = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x, y: r.y, width: r.w, height: r.h });

/** An effect's area or point, for the crop map. angle: the spin disk's, in degrees (+ = clockwise). */
type MapPlace = { key: PlaceKey; value: number[]; angle: number };

/**
 * The spin disk as an SVG path in image UV: the ellipse in the box [x0, y0, x1, y1], turned by
 * `angle` degrees on screen (`tall` = image height / width, so the turn is round on screen).
 * Same shape as toDisk() in parallax.frag.
 */
function diskPath(x0: number, y0: number, x1: number, y1: number, angle: number, tall: number) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const rx = (x1 - x0) / 2, ry = ((y1 - y0) / 2) * tall;
  const a = (angle * Math.PI) / 180;
  const points = Array.from({ length: 48 }, (_, i) => {
    const t = (i / 48) * 2 * Math.PI;
    const px = rx * Math.cos(t), py = ry * Math.sin(t);
    const x = cx + px * Math.cos(a) - py * Math.sin(a);
    const y = cy + (px * Math.sin(a) + py * Math.cos(a)) / tall;
    return `${x.toFixed(4)} ${y.toFixed(4)}`;
  });
  return `M${points.join("L")}Z`;
}

function Dot({ x, y, className }: { x: number; y: number; className: string }) {
  return (
    <span
      className={`pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-black/60 ${className}`}
      style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
    />
  );
}

/** A generic lock screen (status bar, clock, gesture bar) to see what the wallpaper sits under. */
function LockScreenOverlay() {
  return (
    <div className="pointer-events-none absolute inset-0 text-white drop-shadow-[0_1px_3px_rgb(0_0_0_/_0.6)]">
      <div className="flex items-center justify-between px-[6cqw] pt-[3cqw] text-[3.6cqw] font-medium">
        <span>12:30</span>
        <span className="flex gap-[1.5cqw]">
          <span className="h-[3cqw] w-[3cqw] rounded-sm bg-white/90" />
          <span className="h-[3cqw] w-[3cqw] rounded-sm bg-white/90" />
          <span className="h-[3cqw] w-[5.5cqw] rounded-sm bg-white/90" />
        </span>
      </div>
      <div className="mt-[14cqw] text-center">
        <div className="text-[5cqw] font-medium">Thursday, 11 December</div>
        <div className="text-[26cqw] leading-none font-light tracking-tight">12:30</div>
      </div>
      <div className="absolute inset-x-0 bottom-[10cqw] flex justify-between px-[10cqw]">
        <span className="h-[12cqw] w-[12cqw] rounded-full bg-black/35 ring-1 ring-white/30" />
        <span className="h-[12cqw] w-[12cqw] rounded-full bg-black/35 ring-1 ring-white/30" />
      </div>
      <div className="absolute bottom-[2.5cqw] left-1/2 h-[1.2cqw] w-[30cqw] -translate-x-1/2 rounded-full bg-white/80" />
    </div>
  );
}

function MotionBadge({ source }: { source: MotionSource }) {
  const text = {
    gyro: "Gyroscope",
    pointer: "Mouse / touch",
    "needs-permission": "Motion off",
    "no-https": "Gyro needs HTTPS · touch",
  }[source];
  return (
    <span className="rounded-full bg-black/40 px-3 py-1 text-xs text-white/80 backdrop-blur">
      <span className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${source === "gyro" ? "bg-emerald-400" : "bg-white/50"}`} />
      {text}
    </span>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-5 xl:mb-4">
      <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-white/40">{title}</h2>
      {children}
    </section>
  );
}

function Slider(props: {
  label: string;
  hint?: string;
  title?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  digits: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="mb-3 block xl:mb-2" title={props.title}>
      <span className="mb-1 flex items-baseline justify-between text-sm">
        <span>
          {props.label}
          {props.hint && <span className="ml-1.5 text-xs text-white/40">{props.hint}</span>}
        </span>
        <span className="font-mono text-xs text-white/70">{props.value.toFixed(props.digits)}</span>
      </span>
      <input
        type="range"
        className="w-full accent-white"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="mb-2 flex cursor-pointer items-center justify-between text-sm">
      {label}
      <input type="checkbox" className="h-4 w-4 accent-white" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function PanelButton(props: { onClick: () => void; disabled?: boolean; active?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={props.onClick}
      disabled={props.disabled}
      className={`rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40 ${
        props.active ? "bg-white text-black" : "bg-white/10 hover:bg-white/20"
      }`}
    >
      {props.children}
    </button>
  );
}

function IconButton(props: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={props.label}
      onClick={props.onClick}
      className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-xl leading-none backdrop-blur"
    >
      {props.children}
    </button>
  );
}

/**
 * Turns mouse / gyroscope input into the smoothed `uOffset` the shader reads.
 *
 * This file has no web or three.js dependencies on purpose: it's the motion logic the
 * Android app should match (same smoothing formula, same tilt range, same sway).
 */

/** config.json: shared between the web preview and the Android app. */
export type WallpaperConfig = {
  /** How far pixels shift at full tilt, in UV units (0.03 = 3% of the image). */
  movement: number;
  /** Scale-up so the shifted edges stay off-screen. 1 = no zoom. */
  zoom: number;
  /** Per-frame easing factor at 60 fps, 0..1. Lower = smoother and slower. */
  smoothing: number;
  /**
   * 0 = plain easing (`smoothing` alone). Above 0 the offset moves like a spring at the same
   * speed: it carries momentum, swings a little past where the tilt stops and settles back,
   * so the picture feels like it has weight. Higher = bouncier. It never goes past full tilt.
   */
  spring: number;
  /** Gentle automatic motion when there's no input for a moment. */
  autoSway: boolean;
  /** Share of the movement used for up/down tilt, 0..1. 0 = left/right only. */
  vertical: number;
  /**
   * How little you need to tilt the phone for the full effect: full at TILT_RANGE_DEG / sensitivity
   * degrees (1 = 8°, 1.5 ≈ 5.3°). Makes the effect feel stronger without moving pixels further,
   * so nothing more can break.
   */
  sensitivity: number;
  /**
   * The depth (0 = farthest, 1 = nearest) that stays still while everything else moves around
   * it. Set it to the subject's depth (its grey level in depth.png) and the subject stays put
   * while the world turns around it. 0.5 = mid-depth. Away from 0.5 the far or near side moves
   * further, so it needs more zoom (minZoom).
   */
  focusDepth: number;
  /**
   * Depth of field, 0..1, 0 = off: what's nearer or farther than focusDepth goes soft, like a
   * camera focused on the subject. Doesn't animate, but reads the image 9 times per blurred pixel.
   */
  dof: number;
  /** Effects, 0..1 each, 0 = off. sheen: light sweep on near objects that follows the tilt. */
  sheen: number;
  /** Neon lights pulse. Animates constantly (costs battery on a phone). */
  glow: number;
  /** Drifting haze in the far distance. Animates constantly (costs battery on a phone). */
  fog: number;
  /** Rain streaks, hidden behind near objects. Animates constantly. */
  rain: number;
  /** Bands of light rolling in over glowing water, from far to near. Animates constantly. */
  surf: number;
  /** Twinkling glints drifting on glowing water. Animates constantly. */
  sparkle: number;
  /** Autumn leaves tumbling down at three depths, hidden behind near objects. Animates constantly. */
  leaves: number;
  /** Glowing dots that wander and blink, brighter in shadow. Animates constantly. */
  fireflies: number;
  /** Stars in the dark far sky twinkle, plus a shooting star every 8 s. Animates constantly. */
  stars: number;
  /**
   * Surfaces catch a light that swings with the tilt (shading from the depth map), and a
   * highlight slides over shiny ones. Changes only with the tilt, so it costs no battery at rest.
   */
  light: number;
  /** Water ripples, and bright reflections on it (a moon path) glitter. Animates constantly. */
  ripple: number;
  /** Soft out-of-focus specks floating just in front of the scene. Animates constantly. */
  dust: number;
  /** The far sky slowly billows: clouds, nebulae. Animates constantly. */
  drift: number;
  /** The disk in spinArea turns, the inner part faster (a black hole's). Higher = faster. Animates constantly. */
  spin: number;
  /** The disk for `spin`, [x0, y0, x1, y1] (0..1, top-left origin) before spinAngle turns it. */
  spinArea: [number, number, number, number];
  /** Turns the spin disk, in degrees (-90..90), + = clockwise on screen. */
  spinAngle: number;
  /** Water inside fallArea falls (a waterfall), with streaks of foam. Animates constantly. */
  fall: number;
  /** Where `fall` happens, [x0, y0, x1, y1] (0..1, top-left origin). Only the light, white water in it moves. */
  fallArea: [number, number, number, number];
  /** Neon signs now and then glitch, warm lamps flicker like flames. Animates constantly. */
  flicker: number;
  /** Lights of flying cars crossing the far city, behind the buildings. Animates constantly. */
  traffic: number;
  /** Lens flare from the light at flareAt, swinging against the tilt. Changes only with the tilt. */
  flare: number;
  /** The sun or moon for `flare`, [x, y] (0..1, top-left origin). */
  flareAt: [number, number];
  /** Raindrops run down a pane over glassArea and bend the view behind. Animates constantly. */
  glass: number;
  /** Where the pane for `glass` is, [x0, y0, x1, y1] (0..1, top-left origin). */
  glassArea: [number, number, number, number];
  /**
   * Hair, cloth, grass and leaves inside windArea sway in the wind: the box's edges stay put,
   * its middle moves most. Animates constantly.
   */
  wind: number;
  /** What `wind` moves, [x0, y0, x1, y1] (0..1, top-left origin). */
  windArea: [number, number, number, number];
  /** Cherry blossom petals drift down at three depths, behind near objects. Animates constantly. */
  petals: number;
  /** Snow falls at five depths, hidden behind near objects, big soft flakes in front. Animates constantly. */
  snow: number;
  /**
   * Depth of the nearest flakes, 0..1. 1 = in front of everything. Below a window frame's depth
   * keeps the snow outside the window.
   */
  snowFront: number;
  /** Frost on the glass in frostArea. A finger wipes it off and it freezes over again (lib/interact.ts). */
  frost: number;
  /** Where the frosted glass is, [x0, y0, x1, y1] (0..1, top-left origin). Near objects stay in front of it. */
  frostArea: [number, number, number, number];
  /** Fireworks in the far sky, behind everything; a tap sets one off there, holding makes it bigger. Animates constantly. */
  fireworks: number;
  /** Strength of `fireworks` for the first 5 minutes after midnight, local time. 0 = no show. */
  midnight: number;
  /** Clock hands with the real time on the blank clock face in clockArea. */
  clock: number;
  /** The clock face, [x0, y0, x1, y1] (0..1, top-left origin): the box around the circle. */
  clockArea: [number, number, number, number];
  /** Mist rolls over the city in mistArea, behind near objects. A swipe clears it and it closes again. Animates constantly. */
  mist: number;
  /** Where the mist is, [x0, y0, x1, y1] (0..1, top-left origin). */
  mistArea: [number, number, number, number];
  /** Above 0, a tap calls a drone that sweeps its searchlight over the scene and leaves. The value is the light's strength. */
  drone: number;
  /** Above 0, holding makes the lights in powerArea surge (this strongly); letting go blacks them out, then they come back. */
  overcharge: number;
  /** What `overcharge` powers, [x0, y0, x1, y1] (0..1, top-left origin). Leave the sky out. */
  powerArea: [number, number, number, number];
  /** Above 0, a tap on the lantern in lanternArea puts it out, with its light on what's around it (this much of it); another lights it. */
  lantern: number;
  /** The lantern, [x0, y0, x1, y1] (0..1, top-left origin): the box around it. */
  lanternArea: [number, number, number, number];
  /** Above 0, a finger on the wet ground in puddleArea makes ripples (this strong) that bend the reflections. */
  puddles: number;
  /** The wet ground, [x0, y0, x1, y1] (0..1, top-left origin). Its top must be the horizon: the rings' perspective comes from it. */
  puddleArea: [number, number, number, number];
  /**
   * The vehicle in carArea floats and leans with the tilt (this strongly), as a layer of its own over the
   * background layer (needs bg.webp). engine, boost and paint need it above 0. Animates constantly.
   */
  hover: number;
  /** The vehicle, [x0, y0, x1, y1] (0..1, top-left origin): the box right around it. */
  carArea: [number, number, number, number];
  /** Its lights, x, y each (0..1, top-left origin): three thrusters, then two headlights. */
  carLights: number[];
  /** Above 0, a tap on the vehicle starts its engine, another puts it to sleep. */
  engine: number;
  /** Above 0, holding charges a boost (this strong); letting go sends the city rushing past. */
  boost: number;
  /** Above 0, a swipe over the vehicle gives it the next colour. */
  paint: number;
  // ---- Touch channels (INTERACTIVE in lib/interact.ts): new effects like these need no app update ----
  /** A tap makes rings on water that bend the picture. */
  tapRipple: number;
  /** 0 = round rings, 1 = flat, like water seen from low down (not on the sky then). */
  tapRippleFlat: number;
  /** A tap throws a puff of cherry blossom petals. */
  petalBurst: number;
  /** A tap sends out a ring of light that brightens the neon it passes. */
  neonPulse: number;
  /** A tap scatters warm glowing sparks. */
  sparks: number;
  /** A tap sends a wave of bent light through space, behind near objects (nearer than burstDepth). */
  gravity: number;
  /** Steamed-up glass over steamArea. A finger wipes it clear and it steams up again. */
  steam: number;
  /** Where the steamed-up glass is, [x0, y0, x1, y1] (0..1, top-left origin). */
  steamArea: [number, number, number, number];
  /** Haze in the scene's own light drifts through hazeArea. A finger parts it. Animates constantly. */
  haze: number;
  /** Where the haze is, [x0, y0, x1, y1] (0..1, top-left origin). */
  hazeArea: [number, number, number, number];
  /** A finger leaves a trail of glowing stardust. */
  trail: number;
  /** A light follows the finger and shines on the surfaces around it. */
  touchGlow: number;
  /** Water is dragged along by the finger and ripples around it. */
  wake: number;
  /** A swipe turns a sunset picture into day or night, and it stays. The sun is at flareAt. Needs a background layer. */
  dayNight: number;
  /** Hold: the snow hangs still, and rushes on when the finger lifts. A tap stops it for 3 s. The bell rings from clockArea. */
  timeStop: number;
  /** Tap: a paper lantern rises from the far shore of lakeArea; after a whole `starHeart`, a crowd. A few always drift. */
  skyLanterns: number;
  /** Hold: stars join into a heart at heartAt. Let go once it's whole: it beats, then the stars fall. */
  starHeart: number;
  /** Middle of the heart, [x, y] (0..1, top-left origin). */
  heartAt: [number, number];
  /** Tap on the tree at treeAt: the village goes dark, then lights up again from the tree, house by house. */
  villageLights: number;
  /** Middle of the tree, [x, y] (0..1, top-left origin). */
  treeAt: [number, number];
  /** The lake that mirrors the lanterns and the heart, [x0, y0, x1, y1] (0..1, top-left origin). */
  lakeArea: [number, number, number, number];
  /** Hold: the lights in powerArea fill up from the bottom, let go: they flare and a volley goes up. With `fireworks`. */
  countdown: number;
  /** Drag: a blizzard that dies down to a starry sky (above `horizon`). The more is drawn over, the harder it storms. */
  blizzard: number;
  /** Tap on the moon at flareAt: Santa's sleigh flies past it. */
  sleigh: number;
  /** Smoke from the chimney at smokeAt. A tap near it: more. Animates constantly. */
  smoke: number;
  /** The chimney's top, [x, y] (0..1, top-left origin). */
  smokeAt: [number, number];
  /** Drag: the water glows where the finger stirs it, and goes out again. */
  bioTrail: number;
  /** Tap on the moon at flareAt: it flares, its light runs down the water and up the wave around curlAt. */
  moonGlow: number;
  /** Hold still: the wave around curlAt fills with light; let go: glowing spray flies off its tip at crestAt. */
  waveSurge: number;
  /** Tap on the water: a glowing dolphin leaps out of it, somewhere in lakeArea. Needs `horizon`. */
  dolphin: number;
  /** Hold the moon at flareAt: it turns red, and the scene with it; let go: slowly back, over burstLifeSec. */
  bloodMoon: number;
  /** Swipe over the sky: stars fall that way and light up the water where they land. Needs `horizon`. */
  starRain: number;
  /** Middle of the wave's hollow, [x, y] (0..1, top-left origin). */
  curlAt: [number, number];
  /** Tip of the wave's lip, [x, y] (0..1, top-left origin). */
  crestAt: [number, number];
  /** The disk in spinArea breathes, and hot clumps go round in it. Animates constantly. */
  accretion: number;
  /** Tap: an asteroid spirals into the black hole in holeArea, and the disk flares up. */
  infall: number;
  /** Hold: the black hole in holeArea pulls the sky in; let go: two jets shoot out of its poles. */
  jets: number;
  /** The black disc of a black hole, [x0, y0, x1, y1] (0..1, top-left origin). */
  holeArea: [number, number, number, number];
  /** A spaceship's console at work: graphs, the radar in radarArea, and lightning outside at stormAt. Animates constantly. */
  cockpit: number;
  /** The round radar screen, [x0, y0, x1, y1] (0..1, top-left origin). */
  radarArea: [number, number, number, number];
  /** Middle of the storm on the planet, [x, y] (0..1, top-left origin). */
  stormAt: [number, number];
  /** Tap or hold the console (its top is powerArea's): the ship jumps through space, longer after a hold. */
  warp: number;
  /** Tap the planet in globeArea: night falls from homeAt and its cities light up, then day comes back. */
  cityLights: number;
  /** The planet, [x0, y0, x1, y1] (0..1, top-left origin). */
  globeArea: [number, number, number, number];
  /** Where the city lights start, [x, y] (0..1, top-left origin). */
  homeAt: [number, number];
  /** The city lights on the planet below `horizon` twinkle. Animates constantly. */
  nightLights: number;
  /** Tap a planet (planetBig, planetMid, planetSmall): the air around it lights up. Tap the one below `horizon`: its cities do. */
  planetGlow: number;
  /** Tap the open sky: a small star explodes. Hold: a supernova, its shell spreads through the sky. */
  supernova: number;
  /** A planet, [x0, y0, x1, y1] (0..1, top-left origin). */
  planetBig: [number, number, number, number];
  /** A second one, the same. */
  planetMid: [number, number, number, number];
  /** A third one, the same. */
  planetSmall: [number, number, number, number];
  /** Glowing crystals brighten and dim, each in its own time. Animates constantly. */
  crystalBreath: number;
  /** Tap: light runs from the finger from crystal to crystal. */
  crystalPulse: number;
  /** Hold: the crystals charge; let go: a beam from crystalAt opens an aurora in the sky above `horizon`. */
  aurora: number;
  /** Tip of the biggest crystal, [x, y] (0..1, top-left origin). */
  crystalAt: [number, number];
  /** A planet's rings go round and glint: spinArea is their inner edge, turned by spinAngle. Animates constantly. */
  ringFlow: number;
  /** Tap the planet in globeArea or its rings: light runs round the rings. */
  ringPulse: number;
  /** The rings' outer edge, as a multiple of spinArea. */
  ringSize: number;
  /** Tap the sky above `horizon`: a meteor. Swipe: some, that way. Hold: a shower. They light up visorAt. */
  meteors: number;
  /** What mirrors the meteors, [x, y] (0..1, top-left origin). */
  visorAt: [number, number];
  /** Where the sky ends for dayNight, from the top (0..1). */
  horizon: number;
  /** Depth of the layer a wiping finger lands on. For steam, 1 = in front of everything. */
  wipeDepth: number;
  /** Seconds until what was wiped is back. */
  wipeRefreezeSec: number;
  /** Radius of the wiped stroke, in UV across the image. */
  wipeRadius: number;
  /** Depth of the layer a tap's burst is on: what's nearer hides it. Leave the four at their defaults with `fireworks`. */
  burstDepth: number;
  /** Seconds before a burst goes off that it counts from (a firework's rise). 0 for the other effects. */
  burstRiseSec: number;
  /** Seconds a burst lasts. */
  burstLifeSec: number;
  /** Holding this long (ms) gives the biggest burst. */
  burstChargeMs: number;
  /** Depth of the layer the live finger (touchGlow, wake) is on. */
  touchDepth: number;
  /**
   * Extra zoom the wallpaper settles from when it appears (unlock / wallpaper change). 0 = off.
   * It has depth too: near things start a little larger than far ones (UNLOCK_DEPTH in the shader).
   */
  unlockZoom: number;
  /**
   * Framing: the image point (0..1, 0 = left / top) the crop is centred on when the screen's
   * aspect differs from the image's. 0.5 = centre. See cropWindow() in lib/crop.ts.
   */
  focusX: number;
  focusY: number;
  /**
   * "smart": the subject is never cut off. When it doesn't fit the screen, the view zooms out
   * just enough and fills past the image edges with a blurred mirror. Same as "cover" otherwise.
   * "cover": always fill the screen with the image, even if that cuts the subject.
   */
  fit: "smart" | "cover";
  /**
   * [x0, y0, x1, y1], 0..1 with (0,0) = top-left: the part of the image that must stay on screen
   * with fit "smart". Detected from the depth map by `npm run depth`; [0, 0, 1, 1] = the whole image.
   */
  subject: [number, number, number, number];
};

export const DEFAULT_CONFIG: WallpaperConfig = {
  movement: 0.07,
  zoom: 1.09,
  smoothing: 0.1,
  spring: 0,
  autoSway: true,
  vertical: 0.2,
  sensitivity: 1.5,
  focusDepth: 0.5,
  dof: 0,
  sheen: 0.5,
  glow: 0.4,
  fog: 0.4,
  rain: 0,
  surf: 0,
  sparkle: 0,
  leaves: 0,
  fireflies: 0,
  stars: 0,
  light: 0,
  ripple: 0,
  dust: 0,
  drift: 0,
  spin: 0,
  spinArea: [0.2, 0.3, 0.8, 0.45],
  spinAngle: 0,
  fall: 0,
  fallArea: [0.4, 0.4, 0.6, 0.7],
  flicker: 0,
  traffic: 0,
  flare: 0,
  flareAt: [0.5, 0.2],
  glass: 0,
  glassArea: [0, 0, 1, 1],
  wind: 0,
  windArea: [0.3, 0.3, 0.7, 0.7],
  petals: 0,
  snow: 0,
  snowFront: 1,
  frost: 0,
  frostArea: [0, 0, 1, 1],
  fireworks: 0,
  midnight: 0,
  clock: 0,
  clockArea: [0.35, 0.45, 0.65, 0.6],
  mist: 0,
  mistArea: [0, 0.4, 1, 1],
  drone: 0,
  overcharge: 0,
  powerArea: [0, 0.2, 1, 1],
  lantern: 0,
  lanternArea: [0.35, 0.3, 0.65, 0.5],
  puddles: 0,
  puddleArea: [0, 0.6, 1, 1],
  hover: 0,
  carArea: [0.1, 0.4, 0.9, 0.7],
  carLights: [0.2, 0.65, 0.5, 0.7, 0.8, 0.65, 0.4, 0.6, 0.7, 0.6],
  engine: 0,
  boost: 0,
  paint: 0,
  tapRipple: 0,
  tapRippleFlat: 0.5,
  petalBurst: 0,
  neonPulse: 0,
  sparks: 0,
  gravity: 0,
  steam: 0,
  steamArea: [0, 0, 1, 1],
  haze: 0,
  hazeArea: [0, 0.3, 1, 1],
  trail: 0,
  touchGlow: 0,
  wake: 0,
  dayNight: 0,
  timeStop: 0,
  skyLanterns: 0,
  starHeart: 0,
  heartAt: [0.5, 0.27],
  villageLights: 0,
  treeAt: [0.7, 0.65],
  lakeArea: [0, 0.7, 1, 0.9],
  countdown: 0,
  blizzard: 0,
  sleigh: 0,
  smoke: 0,
  smokeAt: [0.5, 0.5],
  bioTrail: 0,
  moonGlow: 0,
  waveSurge: 0,
  dolphin: 0,
  bloodMoon: 0,
  starRain: 0,
  curlAt: [0.45, 0.44],
  crestAt: [0.6, 0.4],
  accretion: 0,
  infall: 0,
  jets: 0,
  holeArea: [0.35, 0.4, 0.65, 0.57],
  cockpit: 0,
  radarArea: [0.4, 0.85, 0.6, 0.96],
  stormAt: [0.6, 0.6],
  warp: 0,
  cityLights: 0,
  globeArea: [0.2, 0.33, 0.8, 0.67],
  homeAt: [0.5, 0.45],
  nightLights: 0,
  planetGlow: 0,
  supernova: 0,
  planetBig: [0.3, 0.45, 0.7, 0.7],
  planetMid: [0.4, 0.35, 0.6, 0.45],
  planetSmall: [0.45, 0.3, 0.55, 0.34],
  crystalBreath: 0,
  crystalPulse: 0,
  aurora: 0,
  crystalAt: [0.5, 0.35],
  ringFlow: 0,
  ringPulse: 0,
  ringSize: 2,
  meteors: 0,
  visorAt: [0.5, 0.5],
  horizon: 0.5,
  wipeDepth: 0.65,
  wipeRefreezeSec: 9,
  wipeRadius: 0.075,
  burstDepth: 0.02,
  burstRiseSec: 0.7,
  burstLifeSec: 2.4,
  burstChargeMs: 1500,
  touchDepth: 0.5,
  unlockZoom: 0.1,
  focusX: 0.5,
  focusY: 0.5,
  fit: "smart",
  subject: [0, 0, 1, 1],
};

/** Length of the unlock-zoom animation. */
export const UNLOCK_ZOOM_MS = 900;

/** Zoom multiplier `ms` after the wallpaper appears: 1 + unlockZoom, easing out to 1. */
export function unlockZoomFactor(unlockZoom: number, ms: number) {
  const t = clamp(ms / UNLOCK_ZOOM_MS, 0, 1);
  const easeOut = 1 - Math.pow(1 - t, 3);
  return 1 + unlockZoom * (1 - easeOut);
}

/** Degrees of rotation away from rest that give full offset (|offset| = 1), at sensitivity 1. */
export const TILT_RANGE_DEG = 8;
/** Auto-sway: how far it swings, as a share of full tilt (left/right, up/down before `vertical`). */
export const SWAY_X = 0.85;
export const SWAY_Y = 0.35;
/** Time constant (s) for the wallpaper to drift back to centre when the phone is held still. */
const RECENTER_SECONDS = 5;
/** Gyroscope readings below this (deg/s) are treated as sensor noise and ignored. */
const GYRO_DEADZONE_DEG_S = 1;
/** Rotation faster than this (deg/s) counts as "the user is moving" (pauses auto-sway). */
const GYRO_ACTIVE_DEG_S = 4;
/** Input must be still this long before auto-sway starts blending in. */
const IDLE_MS = 2000;
/** Time for auto-sway to fade fully in. */
const SWAY_FADE_MS = 1500;
/**
 * Spring (config `spring` > 0): natural frequency = SPRING_SPEED / the plain easing's time
 * constant. At the same `smoothing` it gets to 90% of a tilt in about half the time (0.18 s vs
 * 0.37 s at smoothing 0.1), then swings a little past and settles.
 */
const SPRING_SPEED = 2;
/** Highest natural frequency (rad/s): keeps the spring stable at very high `smoothing`. */
const SPRING_MAX_OMEGA = 200;
/** Spring integration step (s): small and fixed, so it behaves the same at any frame rate. */
const SPRING_STEP = 1 / 240;
/**
 * Spring overshoot is kept inside full tilt: the offset follows the spring as-is up to this,
 * then eases towards 1 without reaching it (so the shift never passes `movement`).
 */
const SOFT_KNEE = 0.85;

type Vec2 = { x: number; y: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Linear up to SOFT_KNEE, then eases towards ±1 (same slope at the knee, so no visible corner). */
export function softLimit(v: number) {
  const a = Math.abs(v);
  if (a <= SOFT_KNEE) return v;
  return Math.sign(v) * (SOFT_KNEE + (1 - SOFT_KNEE) * Math.tanh((a - SOFT_KNEE) / (1 - SOFT_KNEE)));
}

export class MotionController {
  /** Smoothed output: feed this to uOffset. */
  readonly offset: Vec2 = { x: 0, y: 0 };

  private input: Vec2 = { x: 0, y: 0 };
  /** Spring mode: the spring's own position (before softLimit) and velocity. */
  private springPos: Vec2 = { x: 0, y: 0 };
  private springVel: Vec2 = { x: 0, y: 0 };
  private lastActive: Vec2 = { x: 0, y: 0 };
  private lastInputAt = -Infinity;
  private time = 0;
  /** Degrees for full offset: TILT_RANGE_DEG / config.sensitivity, set each update(). */
  private range = TILT_RANGE_DEG;

  /** Gyroscope path: rotation integrated from rotation rate, in degrees. */
  private rotated: Vec2 | null = null;
  /** Fallback path (no gyroscope): absolute tilt angles from the accelerometer/compass. */
  private gyro: { beta: number; gamma: number } | null = null;
  private gyroRest: { beta: number; gamma: number } | null = null;

  /** Mouse or touch position, each axis -1..1, +x right, +y up. */
  setPointer(x: number, y: number, now: number) {
    this.setInput(clamp(x, -1, 1), clamp(y, -1, 1), now);
  }

  /** Pointer left the window: drift back to centre. */
  releasePointer() {
    this.input = { x: 0, y: 0 };
  }

  /**
   * Preferred input: gyroscope rotation speed (DeviceMotionEvent.rotationRate, deg/s).
   * betaRate = rotation around the screen's horizontal axis (tilt up/down),
   * gammaRate = rotation around the screen's vertical axis (tilt left/right).
   * Works the same at any holding angle, unlike absolute angles, which become unreliable
   * for left/right tilt when the phone is held upright.
   */
  setRotationRate(betaRate: number, gammaRate: number, dt: number, now: number) {
    const dz = (v: number) => (Math.abs(v) < GYRO_DEADZONE_DEG_S ? 0 : v);
    const r = this.rotated ?? { x: 0, y: 0 };
    // Clamp to the tilt range so turning back responds immediately (no wind-up).
    const range = this.range;
    r.x = clamp(r.x + dz(gammaRate) * dt, -range, range);
    r.y = clamp(r.y + dz(betaRate) * dt, -range, range);
    this.rotated = r;
    if (Math.hypot(betaRate, gammaRate) > GYRO_ACTIVE_DEG_S) this.lastInputAt = now;
  }

  /** Fallback for phones without a gyroscope: DeviceOrientationEvent beta/gamma, in degrees. */
  setOrientation(beta: number, gamma: number) {
    this.gyro = { beta, gamma };
    if (!this.gyroRest) this.gyroRest = { beta, gamma };
  }

  /** True once any motion sensor has sent data (mouse/touch input is then ignored). */
  get hasGyro() {
    return this.rotated !== null || this.gyro !== null;
  }

  /** Advance by dt seconds and return the new smoothed offset. Call once per frame. */
  update(dt: number, now: number, config: WallpaperConfig): Vec2 {
    this.time += dt;
    this.range = TILT_RANGE_DEG / clamp(config.sensitivity, 0.5, 3);

    if (this.rotated) {
      // Rotation decays back to 0, so the wallpaper re-centres whenever the phone is still.
      const decay = Math.exp(-dt / RECENTER_SECONDS);
      this.rotated.x *= decay;
      this.rotated.y *= decay;
      this.input = { x: this.rotated.x / this.range, y: this.rotated.y / this.range };
    } else if (this.gyro && this.gyroRest) {
      // The resting angle slowly follows how the phone is held, so any holding angle
      // (sitting, lying down) becomes the neutral position after a few seconds.
      const k = 1 - Math.exp(-dt / RECENTER_SECONDS);
      this.gyroRest.beta += (this.gyro.beta - this.gyroRest.beta) * k;
      this.gyroRest.gamma += (this.gyro.gamma - this.gyroRest.gamma) * k;

      const x = (this.gyro.gamma - this.gyroRest.gamma) / this.range;
      const y = (this.gyro.beta - this.gyroRest.beta) / this.range;
      this.setInput(clamp(x, -1, 1), clamp(y, -1, 1), now);
    }

    let target = this.input;
    if (config.autoSway) {
      // Fade from live input to a slow figure-of-eight sway when input has been still.
      const idle = now - this.lastInputAt;
      const w = clamp((idle - IDLE_MS) / SWAY_FADE_MS, 0, 1);
      const sway = {
        x: Math.sin(this.time * 0.55) * SWAY_X,
        y: Math.sin(this.time * 0.37 + 1.3) * SWAY_Y,
      };
      target = {
        x: this.input.x * (1 - w) + sway.x * w,
        y: this.input.y * (1 - w) + sway.y * w,
      };
    }

    // Up/down tilt is scaled down: mostly left/right motion feels calmer.
    target = { x: target.x, y: target.y * clamp(config.vertical, 0, 1) };

    if (config.spring > 0) {
      this.stepSpring(target, dt, config);
      return this.offset;
    }

    // Exponential easing, independent of frame rate: `smoothing` is the fraction of
    // the remaining distance covered in one 60 fps frame.
    const s = clamp(config.smoothing, 0.001, 1);
    const a = 1 - Math.pow(1 - s, dt * 60);
    this.offset.x += (target.x - this.offset.x) * a;
    this.offset.y += (target.y - this.offset.y) * a;
    // So switching to spring mode starts from here, at rest.
    this.springPos = { x: this.offset.x, y: this.offset.y };
    this.springVel = { x: 0, y: 0 };
    return this.offset;
  }

  /**
   * Damped spring towards `target`, with momentum. Damping ratio 1 - 0.8 * spring: spring 0.5
   * overshoots a step by about 9%. Semi-implicit Euler in fixed SPRING_STEP substeps.
   */
  private stepSpring(target: Vec2, dt: number, config: WallpaperConfig) {
    // The plain easing's time constant (s) for this `smoothing`, and the spring's frequency from it.
    const s = clamp(config.smoothing, 0.001, 0.999);
    const tau = -1 / (60 * Math.log(1 - s));
    const omega = Math.min(SPRING_SPEED / tau, SPRING_MAX_OMEGA);
    const zeta = 1 - 0.8 * clamp(config.spring, 0, 1);
    const p = this.springPos;
    const v = this.springVel;
    for (let left = dt; left > 1e-6; left -= SPRING_STEP) {
      const h = Math.min(SPRING_STEP, left);
      v.x += (omega * omega * (target.x - p.x) - 2 * zeta * omega * v.x) * h;
      v.y += (omega * omega * (target.y - p.y) - 2 * zeta * omega * v.y) * h;
      p.x += v.x * h;
      p.y += v.y * h;
    }
    // Overshoot stays inside full tilt (|offset| < 1), so the edge and stretch limits still hold.
    this.offset.x = softLimit(p.x);
    this.offset.y = softLimit(p.y);
  }

  private setInput(x: number, y: number, now: number) {
    this.input = { x, y };
    // Small sensor noise shouldn't count as "the user is moving".
    if (Math.hypot(x - this.lastActive.x, y - this.lastActive.y) > 0.03) {
      this.lastActive = { x, y };
      this.lastInputAt = now;
    }
  }
}

/**
 * Largest shift of any pixel at full tilt, in UV units: |uOffset| <= 1 and |depth - focusDepth|
 * is at most the larger of focusDepth and 1 - focusDepth (0.5 at the default mid-depth).
 */
export const maxShift = (movement: number, focusDepth = 0.5) =>
  movement * Math.max(clamp(focusDepth, 0, 1), 1 - clamp(focusDepth, 0, 1));

/** Smallest zoom that keeps the parallax shift for `movement` inside the image (see edgeCheck). */
export const minZoom = (movement: number, focusDepth = 0.5) =>
  Math.ceil((1 / (1 - 2 * maxShift(movement, focusDepth))) * 1000) / 1000;

/**
 * Largest shift of any pixel (UV units) vs. the margin the zoom leaves at each edge.
 * If shift > margin, the image edge's last row of pixels gets stretched into view.
 */
export function edgeCheck(config: WallpaperConfig) {
  const shift = maxShift(config.movement, config.focusDepth);
  const margin = (1 - 1 / config.zoom) / 2;
  return { maxShift: shift, margin, ok: shift <= margin };
}

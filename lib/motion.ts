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
  /** Extra zoom the wallpaper settles from when it appears (unlock / wallpaper change). 0 = off. */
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
  autoSway: true,
  vertical: 0.2,
  sensitivity: 1.5,
  sheen: 0.5,
  glow: 0.4,
  fog: 0.4,
  rain: 0,
  surf: 0,
  sparkle: 0,
  leaves: 0,
  fireflies: 0,
  stars: 0,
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

type Vec2 = { x: number; y: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class MotionController {
  /** Smoothed output: feed this to uOffset. */
  readonly offset: Vec2 = { x: 0, y: 0 };

  private input: Vec2 = { x: 0, y: 0 };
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

    // Exponential easing, independent of frame rate: `smoothing` is the fraction of
    // the remaining distance covered in one 60 fps frame.
    const s = clamp(config.smoothing, 0.001, 1);
    const a = 1 - Math.pow(1 - s, dt * 60);
    this.offset.x += (target.x - this.offset.x) * a;
    this.offset.y += (target.y - this.offset.y) * a;
    return this.offset;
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
 * Largest shift of any pixel (UV units) vs. the margin the zoom leaves at each edge.
 * If shift > margin, the image edge's last row of pixels gets stretched into view.
 */
/** Smallest zoom that keeps the parallax shift for `movement` inside the image (see edgeCheck). */
export const minZoom = (movement: number) => Math.ceil((1 / (1 - movement)) * 1000) / 1000;

export function edgeCheck(config: WallpaperConfig) {
  const maxShift = config.movement * 0.5; // |uOffset| <= 1 and |depth - FOCUS| <= 0.5
  const margin = (1 - 1 / config.zoom) / 2;
  return { maxShift, margin, ok: maxShift <= margin };
}

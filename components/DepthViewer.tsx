"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  MAX_BURSTS,
  MAX_RINGS,
  TouchEffects,
  WIPE_H,
  WIPE_W,
  clockHands,
  fireworksNow,
  hasTouch,
  touchToImage,
} from "@/lib/interact";
import { shaderFor } from "@/lib/shaderVariant";
import { unlockZoomFactor, type MotionController, type WallpaperConfig } from "@/lib/motion";

/** Served from /public, so the exact file the Android app uses is also what the web runs. */
const FRAGMENT_SHADER_URL = "/shaders/parallax.frag";

/** Seconds on the shader's clock, wrapped so the float keeps its precision on phones. */
const shaderTime = (ms: number) => (ms / 1000) % 1000;

/** Full-screen quad: position is already in clip space, so no camera maths needed. */
const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

type Props = {
  imageUrl: string;
  depthUrl: string;
  /**
   * The background layer (bg.webp, from `npm run bg`), if the pack has one: tilting then shows
   * real-looking background next to near objects instead of stretched pixels.
   */
  bgUrl?: string | null;
  /**
   * A video loop of the same picture (loop.mp4), if the pack has one: it plays in place of the
   * image, muted and looped. The depth map stays the still's, so the loop must keep the framing
   * (see VIDEO_LOOPS.md). The still shows until the video has a frame, and if it can't play.
   */
  loopUrl?: string | null;
  /** image width / height */
  imageAspect: number;
  config: WallpaperConfig;
  motion: MotionController;
  /** Debug: draw the depth map instead of the image (same parallax). */
  showDepth?: boolean;
  /** Change this number to replay the unlock-zoom animation. */
  replayToken?: number;
  /** Stress test: tint stretched pixels red. */
  stress?: boolean;
  /** Hold the tilt here (each axis -1..1, before `vertical`) instead of following the input. */
  tiltOverride?: { x: number; y: number } | null;
  /** The time for the clock and the midnight fireworks. Default: now. Keep it stable (useCallback). */
  clock?: () => Date;
  /** Stop drawing (e.g. while scrolled off screen) to save battery. */
  paused?: boolean;
  /** Position + size of the viewer, e.g. "absolute inset-0". Default: "relative". */
  className?: string;
};

const realClock = () => new Date();

type VideoLoop = { video: HTMLVideoElement; texture: THREE.VideoTexture | null };

type Textures = {
  image: THREE.Texture;
  depth: THREE.Texture;
  blur: THREE.Texture;
  bg: THREE.Texture | null;
  aspect: number;
};

/** Width the smart-fit fill texture is halved down to (see uBlur in parallax.frag). */
const BLUR_MAX_WIDTH = 32;

/**
 * The tiny image copy for the smart-fit fill: halve with smoothing until at most
 * BLUR_MAX_WIDTH wide. Android does the same with Bitmap.createScaledBitmap(…, filter = true).
 */
function makeBlurTexture(image: HTMLImageElement | ImageBitmap) {
  let src: CanvasImageSource = image;
  let w = image.width, h = image.height;
  while (w > BLUR_MAX_WIDTH) {
    const next = Object.assign(document.createElement("canvas"), {
      width: Math.max(1, Math.floor(w / 2)),
      height: Math.max(1, Math.floor(h / 2)),
    });
    const ctx = next.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, next.width, next.height);
    src = next;
    w = next.width;
    h = next.height;
  }
  const tex = new THREE.CanvasTexture(src as HTMLCanvasElement);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/**
 * Renders a wallpaper with depth parallax. Reusable anywhere a live 3D preview is needed:
 * pass a pack's image + depth URLs, its config and a MotionController.
 */
export default function DepthViewer({
  imageUrl,
  depthUrl,
  bgUrl = null,
  loopUrl = null,
  imageAspect,
  config,
  motion,
  showDepth = false,
  replayToken = 0,
  stress = false,
  tiltOverride = null,
  clock = realClock,
  paused = false,
  className,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);
  /** Which image finished loading (or failed): "loading" is derived from this. */
  const [loaded, setLoaded] = useState<{ url: string; error?: string } | null>(null);
  const loading = loaded?.url !== imageUrl;
  const error = fatalError ?? (loaded?.url === imageUrl ? loaded.error : undefined);

  // The render loop reads the latest props from refs, so slider changes
  // don't rebuild the WebGL scene.
  const configRef = useRef(config);
  const showDepthRef = useRef(showDepth);
  const stressRef = useRef(stress);
  const tiltOverrideRef = useRef(tiltOverride);
  const pausedRef = useRef(paused);
  const clockRef = useRef(clock);
  const [touch] = useState(() => new TouchEffects());
  /** uOffset as last drawn, to find what a touch lands on. */
  const offsetRef = useRef({ x: 0, y: 0 });
  const texturesRef = useRef<Textures | null>(null);
  const videoRef = useRef<VideoLoop | null>(null);
  /** When the wallpaper last appeared (performance.now()), for the unlock-zoom animation. */
  const shownAtRef = useRef(0);
  useEffect(() => {
    if (replayToken) shownAtRef.current = performance.now();
  }, [replayToken]);
  useEffect(() => {
    configRef.current = config;
    showDepthRef.current = showDepth;
    stressRef.current = stress;
    tiltOverrideRef.current = tiltOverride;
    pausedRef.current = paused;
    clockRef.current = clock;
  }, [config, showDepth, stress, tiltOverride, paused, clock]);

  // ---- WebGL setup: once per mount ----
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "low-power" });
    } catch {
      queueMicrotask(() => setFatalError("WebGL is not available in this browser."));
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.Camera(); // unused by the shader, but render() needs one
    const geometry = new THREE.PlaneGeometry(2, 2);
    // The wiped part of the frost, redrawn on the CPU while it changes.
    const wipeTexture = new THREE.DataTexture(touch.wipe, WIPE_W, WIPE_H, THREE.RedFormat);
    wipeTexture.magFilter = THREE.LinearFilter;
    wipeTexture.minFilter = THREE.LinearFilter;
    wipeTexture.needsUpdate = true;
    const uniforms = {
      uImage: { value: null as THREE.Texture | null },
      uDepth: { value: null as THREE.Texture | null },
      uBlur: { value: null as THREE.Texture | null },
      uBg: { value: null as THREE.Texture | null },
      uHasBg: { value: 0 },
      uOffset: { value: new THREE.Vector2() },
      uMovement: { value: 0 },
      uFocusDepth: { value: 0.5 },
      uDof: { value: 0 },
      uZoom: { value: 1 },
      uUnlock: { value: 1 },
      uCover: { value: new THREE.Vector2(1, 1) },
      uFocus: { value: new THREE.Vector2(0.5, 0.5) },
      uFit: { value: 0 },
      uSubject: { value: new THREE.Vector4(0, 0, 1, 1) },
      uTime: { value: 0 },
      uSheen: { value: 0 },
      uGlow: { value: 0 },
      uFog: { value: 0 },
      uRain: { value: 0 },
      uSurf: { value: 0 },
      uSparkle: { value: 0 },
      uLeaves: { value: 0 },
      uFireflies: { value: 0 },
      uStars: { value: 0 },
      uLight: { value: 0 },
      uRipple: { value: 0 },
      uDust: { value: 0 },
      uDrift: { value: 0 },
      uSpin: { value: 0 },
      uSpinArea: { value: new THREE.Vector4(0.5, 0.5, 0.3, 0.1) },
      uSpinAngle: { value: 0 },
      uFall: { value: 0 },
      uFallArea: { value: new THREE.Vector4(0, 0, 1, 1) },
      uFlicker: { value: 0 },
      uTraffic: { value: 0 },
      uFlare: { value: 0 },
      uFlareAt: { value: new THREE.Vector2(0.5, 0.8) },
      uGlass: { value: 0 },
      uGlassArea: { value: new THREE.Vector4(0, 0, 1, 1) },
      uWind: { value: 0 },
      uWindArea: { value: new THREE.Vector4(0, 0, 1, 1) },
      uPetals: { value: 0 },
      uSnow: { value: 0 },
      uSnowFront: { value: 1 },
      uFrost: { value: 0 },
      uFrostArea: { value: new THREE.Vector4(0, 0, 1, 1) },
      uWipe: { value: wipeTexture },
      uFireworks: { value: 0 },
      uBursts: { value: Array.from({ length: MAX_BURSTS }, () => new THREE.Vector4()) },
      uClock: { value: 0 },
      uClockArea: { value: new THREE.Vector4(0.5, 0.5, 0.1, 0.05) },
      uClockHands: { value: new THREE.Vector3() },
      uMist: { value: 0 },
      uMistArea: { value: new THREE.Vector4(0, 0, 1, 1) },
      uDrone: { value: new THREE.Vector4() },
      uPower: { value: new THREE.Vector2() },
      uPowerArea: { value: new THREE.Vector4(0, 0, 1, 1) },
      uLantern: { value: new THREE.Vector2() },
      uLanternArea: { value: new THREE.Vector4(0.5, 0.5, 0.1, 0.1) },
      uRings: { value: Array.from({ length: MAX_RINGS }, () => new THREE.Vector4()) },
      uPuddleArea: { value: new THREE.Vector4(0, 0, 1, 1) },
      uHover: { value: 0 },
      uCarArea: { value: new THREE.Vector4(0.5, 0.5, 0.1, 0.1) },
      uCar: { value: new THREE.Vector4() },
      uDrive: { value: new THREE.Vector4() },
      uPaint: { value: new THREE.Vector4() },
      uCarLights: { value: Array.from({ length: 5 }, () => new THREE.Vector2()) },
      uTouch: { value: new THREE.Vector4() },
      uTouchVel: { value: new THREE.Vector2() },
      uTouchDepth: { value: 0.5 },
      uBurstDepth: { value: 0 },
      uBurstRiseSec: { value: 0 },
      uBurstLifeSec: { value: 1 },
      uWipeDepth: { value: 0.65 },
      uTapRipple: { value: 0 },
      uTapRippleFlat: { value: 0 },
      uPetalBurst: { value: 0 },
      uNeonPulse: { value: 0 },
      uSparks: { value: 0 },
      uGravity: { value: 0 },
      uSteam: { value: 0 },
      uSteamArea: { value: new THREE.Vector4(0, 0, 1, 1) },
      uHaze: { value: 0 },
      uHazeArea: { value: new THREE.Vector4(0, 0, 1, 1) },
      uTrail: { value: 0 },
      uTouchGlow: { value: 0 },
      uWake: { value: 0 },
      uDayNight: { value: 0 },
      uHorizon: { value: 0.5 },
      uTimeOfDay: { value: 0 },
      uTimeStop: { value: 0 },
      uSkyLanterns: { value: 0 },
      uStarHeart: { value: 0 },
      uVillageLights: { value: 0 },
      uHeartAt: { value: new THREE.Vector2(0.5, 0.73) },
      uTreeAt: { value: new THREE.Vector2(0.7, 0.35) },
      uCountdown: { value: 0 },
      uBlizzard: { value: 0 },
      uSleigh: { value: 0 },
      uSmoke: { value: 0 },
      uLakeArea: { value: new THREE.Vector4(0, 0, 1, 1) },
      uSmokeAt: { value: new THREE.Vector2(0.5, 0.5) },
      uBioTrail: { value: 0 },
      uMoonGlow: { value: 0 },
      uWaveSurge: { value: 0 },
      uDolphin: { value: 0 },
      uBloodMoon: { value: 0 },
      uStarRain: { value: 0 },
      uCurlAt: { value: new THREE.Vector2(0.45, 0.56) },
      uCrestAt: { value: new THREE.Vector2(0.6, 0.6) },
      uWipeRefreezeSec: { value: 9 },
      uAccretion: { value: 0 },
      uInfall: { value: 0 },
      uJets: { value: 0 },
      uCockpit: { value: 0 },
      uWarp: { value: 0 },
      uCityLights: { value: 0 },
      uHoleArea: { value: new THREE.Vector4(0.5, 0.5, 0.3, 0.2) },
      uRadarArea: { value: new THREE.Vector4(0.5, 0.5, 0.3, 0.2) },
      uGlobeArea: { value: new THREE.Vector4(0.5, 0.5, 0.3, 0.2) },
      uStormAt: { value: new THREE.Vector2(0.5, 0.5) },
      uNightLights: { value: 0 },
      uPlanetGlow: { value: 0 },
      uSupernova: { value: 0 },
      uPlanetBig: { value: new THREE.Vector4(0.5, 0.5, 0.3, 0.2) },
      uPlanetMid: { value: new THREE.Vector4(0.5, 0.5, 0.3, 0.2) },
      uPlanetSmall: { value: new THREE.Vector4(0.5, 0.5, 0.3, 0.2) },
      uCrystalBreath: { value: 0 },
      uCrystalPulse: { value: 0 },
      uAurora: { value: 0 },
      uCrystalAt: { value: new THREE.Vector2(0.5, 0.5) },
      uRingFlow: { value: 0 },
      uRingPulse: { value: 0 },
      uRingSize: { value: 0 },
      uMeteors: { value: 0 },
      uVisorAt: { value: new THREE.Vector2(0.5, 0.5) },
      uHomeAt: { value: new THREE.Vector2(0.5, 0.5) },
      uStress: { value: 0 },
    };
    let material: THREE.ShaderMaterial | null = null;
    let disposed = false;
    const mesh = new THREE.Mesh(geometry);

    // The shader for the config in `forConfig`, with only its own effects (much quicker to start). It compiles in the background where the browser can (the page
    // stays smooth); until then the last one keeps drawing.
    let source: string | null = null;
    let forConfig: WallpaperConfig | null = null;
    let wanted = "";
    const compileFor = (cfg: WallpaperConfig) => {
      if (!source || forConfig === cfg) return;
      forConfig = cfg;
      const fragmentShader = shaderFor(source, cfg);
      if (fragmentShader === wanted) return;
      wanted = fragmentShader;
      const next = new THREE.ShaderMaterial({ vertexShader: VERTEX_SHADER, fragmentShader, uniforms });
      renderer.compileAsync(new THREE.Mesh(geometry, next), camera, scene).then(() => {
        if (disposed || wanted !== fragmentShader) return next.dispose(); // another wallpaper by now
        material?.dispose();
        material = mesh.material = next;
        scene.add(mesh);
      }, () => setFatalError("Could not load the shader."));
    };

    fetch(FRAGMENT_SHADER_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`shader ${r.status}`);
        return r.text();
      })
      .then((text) => {
        source = text;
        if (!disposed) compileFor(configRef.current);
      })
      .catch(() => setFatalError("Could not load the shader."));

    const resize = () => {
      const { clientWidth, clientHeight } = container;
      if (clientWidth && clientHeight) renderer.setSize(clientWidth, clientHeight, false);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 0.1); // cap: no jump after a background tab
      last = now;
      if (pausedRef.current) return;

      const cfg = configRef.current;
      compileFor(cfg);
      const live = motion.update(dt, now, cfg);
      const hold = tiltOverrideRef.current;
      const offset = hold ? { x: hold.x, y: hold.y * cfg.vertical } : live;
      const tex = texturesRef.current;
      if (!material || !tex) return;

      const { width, height } = renderer.domElement;
      const screenAspect = width / height;
      if (screenAspect > tex.aspect) uniforms.uCover.value.set(1, tex.aspect / screenAspect);
      else uniforms.uCover.value.set(screenAspect / tex.aspect, 1);

      uniforms.uImage.value = showDepthRef.current ? tex.depth : (videoRef.current?.texture ?? tex.image);
      uniforms.uDepth.value = tex.depth;
      uniforms.uBlur.value = tex.blur;
      // No background layer in depth view: its colours would show in the gaps.
      uniforms.uBg.value = tex.bg ?? tex.image;
      uniforms.uHasBg.value = tex.bg && !showDepthRef.current ? 1 : 0;
      uniforms.uOffset.value.set(offset.x, offset.y);
      uniforms.uMovement.value = cfg.movement;
      uniforms.uFocusDepth.value = cfg.focusDepth;
      // Texture UV runs bottom-up, config's focusY top-down.
      uniforms.uFocus.value.set(cfg.focusX, 1 - cfg.focusY);
      uniforms.uFit.value = cfg.fit === "smart" ? 1 : 0;
      const [x0, y0, x1, y1] = cfg.subject;
      uniforms.uSubject.value.set(x0, 1 - y1, x1, 1 - y0);
      uniforms.uZoom.value = cfg.zoom;
      uniforms.uUnlock.value = unlockZoomFactor(cfg.unlockZoom, now - shownAtRef.current);
      uniforms.uTime.value = shaderTime(now);
      // Effects are off in depth view, so the raw depth map is visible.
      const fx = showDepthRef.current ? 0 : 1;
      uniforms.uDof.value = cfg.dof * fx;
      uniforms.uSheen.value = cfg.sheen * fx;
      uniforms.uGlow.value = cfg.glow * fx;
      uniforms.uFog.value = cfg.fog * fx;
      uniforms.uRain.value = cfg.rain * fx;
      uniforms.uSurf.value = cfg.surf * fx;
      uniforms.uSparkle.value = cfg.sparkle * fx;
      uniforms.uLeaves.value = cfg.leaves * fx;
      uniforms.uFireflies.value = cfg.fireflies * fx;
      uniforms.uStars.value = cfg.stars * fx;
      uniforms.uLight.value = cfg.light * fx;
      uniforms.uRipple.value = cfg.ripple * fx;
      uniforms.uDust.value = cfg.dust * fx;
      uniforms.uDrift.value = cfg.drift * fx;
      uniforms.uSpin.value = cfg.spin * fx;
      {
        // Disk centre and radii in texture UV (v up); the angle turns the other way with v up.
        const [sx0, sy0, sx1, sy1] = cfg.spinArea;
        uniforms.uSpinArea.value.set((sx0 + sx1) / 2, 1 - (sy0 + sy1) / 2, (sx1 - sx0) / 2, (sy1 - sy0) / 2);
        uniforms.uSpinAngle.value = (-cfg.spinAngle * Math.PI) / 180;
      }
      uniforms.uFall.value = cfg.fall * fx;
      uniforms.uFallArea.value.set(cfg.fallArea[0], 1 - cfg.fallArea[3], cfg.fallArea[2], 1 - cfg.fallArea[1]);
      uniforms.uFlicker.value = cfg.flicker * fx;
      uniforms.uTraffic.value = cfg.traffic * fx;
      uniforms.uFlare.value = cfg.flare * fx;
      uniforms.uFlareAt.value.set(cfg.flareAt[0], 1 - cfg.flareAt[1]);
      uniforms.uGlass.value = cfg.glass * fx;
      uniforms.uGlassArea.value.set(cfg.glassArea[0], 1 - cfg.glassArea[3], cfg.glassArea[2], 1 - cfg.glassArea[1]);
      uniforms.uWind.value = cfg.wind * fx;
      uniforms.uWindArea.value.set(cfg.windArea[0], 1 - cfg.windArea[3], cfg.windArea[2], 1 - cfg.windArea[1]);
      uniforms.uPetals.value = cfg.petals * fx;
      uniforms.uSnow.value = cfg.snow * fx;
      uniforms.uSnowFront.value = cfg.snowFront;
      uniforms.uFrost.value = cfg.frost * fx;
      uniforms.uFrostArea.value.set(cfg.frostArea[0], 1 - cfg.frostArea[3], cfg.frostArea[2], 1 - cfg.frostArea[1]);
      const time = clockRef.current();
      uniforms.uFireworks.value = fireworksNow(cfg, time) * fx;
      uniforms.uClock.value = cfg.clock * fx;
      if (cfg.clock > 0) {
        const [cx0, cy0, cx1, cy1] = cfg.clockArea;
        uniforms.uClockArea.value.set((cx0 + cx1) / 2, 1 - (cy0 + cy1) / 2, (cx1 - cx0) / 2, (cy1 - cy0) / 2);
        uniforms.uClockHands.value.set(...clockHands(time));
      }
      if (touch.update(dt, now)) wipeTexture.needsUpdate = true;
      touch.bursts.forEach((b, i) => uniforms.uBursts.value[i].set(b.x, b.y, b.age, b.size));
      uniforms.uMist.value = cfg.mist * fx;
      uniforms.uMistArea.value.set(cfg.mistArea[0], 1 - cfg.mistArea[3], cfg.mistArea[2], 1 - cfg.mistArea[1]);
      const { drone, power } = touch;
      if (drone && fx) uniforms.uDrone.value.set(drone.x, drone.y, drone.light * cfg.drone, 1 + drone.bank);
      else uniforms.uDrone.value.set(0, 0, 0, 0);
      uniforms.uPower.value.set(power.charge * fx, power.outage * fx);
      uniforms.uPowerArea.value.set(cfg.powerArea[0], 1 - cfg.powerArea[3], cfg.powerArea[2], 1 - cfg.powerArea[1]);
      uniforms.uLantern.value.set(cfg.lantern * fx, touch.lanternOut);
      const [lx0, ly0, lx1, ly1] = cfg.lanternArea;
      uniforms.uLanternArea.value.set((lx0 + lx1) / 2, 1 - (ly0 + ly1) / 2, (lx1 - lx0) / 2, (ly1 - ly0) / 2);
      touch.rings.forEach((r, i) => uniforms.uRings.value[i].set(r.x, r.y, r.age, r.strength * cfg.puddles * fx));
      uniforms.uPuddleArea.value.set(cfg.puddleArea[0], 1 - cfg.puddleArea[3], cfg.puddleArea[2], 1 - cfg.puddleArea[1]);
      // Touch channels: what they are used for is up to these effects.
      const { pointer } = touch;
      uniforms.uTouch.value.set(pointer.x, pointer.y, pointer.presence, pointer.age);
      uniforms.uTouchVel.value.set(pointer.vx, pointer.vy);
      uniforms.uTouchDepth.value = cfg.touchDepth;
      uniforms.uBurstDepth.value = cfg.burstDepth;
      uniforms.uBurstRiseSec.value = cfg.burstRiseSec;
      uniforms.uBurstLifeSec.value = cfg.burstLifeSec;
      uniforms.uWipeDepth.value = cfg.wipeDepth;
      uniforms.uTapRipple.value = cfg.tapRipple * fx;
      uniforms.uTapRippleFlat.value = cfg.tapRippleFlat;
      uniforms.uPetalBurst.value = cfg.petalBurst * fx;
      uniforms.uNeonPulse.value = cfg.neonPulse * fx;
      uniforms.uSparks.value = cfg.sparks * fx;
      uniforms.uGravity.value = cfg.gravity * fx;
      uniforms.uSteam.value = cfg.steam * fx;
      uniforms.uSteamArea.value.set(cfg.steamArea[0], 1 - cfg.steamArea[3], cfg.steamArea[2], 1 - cfg.steamArea[1]);
      uniforms.uHaze.value = cfg.haze * fx;
      uniforms.uHazeArea.value.set(cfg.hazeArea[0], 1 - cfg.hazeArea[3], cfg.hazeArea[2], 1 - cfg.hazeArea[1]);
      uniforms.uTrail.value = cfg.trail * fx;
      uniforms.uTouchGlow.value = cfg.touchGlow * fx;
      uniforms.uWake.value = cfg.wake * fx;
      uniforms.uDayNight.value = cfg.dayNight * fx;
      uniforms.uHorizon.value = cfg.horizon;
      uniforms.uTimeOfDay.value = touch.timeOfDay;
      uniforms.uTimeStop.value = cfg.timeStop * fx;
      uniforms.uSkyLanterns.value = cfg.skyLanterns * fx;
      uniforms.uStarHeart.value = cfg.starHeart * fx;
      uniforms.uVillageLights.value = cfg.villageLights * fx;
      uniforms.uHeartAt.value.set(cfg.heartAt[0], 1 - cfg.heartAt[1]);
      uniforms.uTreeAt.value.set(cfg.treeAt[0], 1 - cfg.treeAt[1]);
      uniforms.uCountdown.value = cfg.countdown * fx;
      uniforms.uBlizzard.value = cfg.blizzard * fx;
      uniforms.uSleigh.value = cfg.sleigh * fx;
      uniforms.uSmoke.value = cfg.smoke * fx;
      uniforms.uLakeArea.value.set(cfg.lakeArea[0], 1 - cfg.lakeArea[3], cfg.lakeArea[2], 1 - cfg.lakeArea[1]);
      uniforms.uSmokeAt.value.set(cfg.smokeAt[0], 1 - cfg.smokeAt[1]);
      uniforms.uBioTrail.value = cfg.bioTrail * fx;
      uniforms.uMoonGlow.value = cfg.moonGlow * fx;
      uniforms.uWaveSurge.value = cfg.waveSurge * fx;
      uniforms.uDolphin.value = cfg.dolphin * fx;
      uniforms.uBloodMoon.value = cfg.bloodMoon * fx;
      uniforms.uStarRain.value = cfg.starRain * fx;
      uniforms.uCurlAt.value.set(cfg.curlAt[0], 1 - cfg.curlAt[1]);
      uniforms.uCrestAt.value.set(cfg.crestAt[0], 1 - cfg.crestAt[1]);
      uniforms.uWipeRefreezeSec.value = cfg.wipeRefreezeSec;
      uniforms.uAccretion.value = cfg.accretion * fx;
      uniforms.uInfall.value = cfg.infall * fx;
      uniforms.uJets.value = cfg.jets * fx;
      uniforms.uCockpit.value = cfg.cockpit * fx;
      uniforms.uWarp.value = cfg.warp * fx;
      uniforms.uCityLights.value = cfg.cityLights * fx;
      for (const [u, [ax0, ay0, ax1, ay1]] of [
        [uniforms.uHoleArea, cfg.holeArea],
        [uniforms.uRadarArea, cfg.radarArea],
        [uniforms.uGlobeArea, cfg.globeArea],
        [uniforms.uPlanetBig, cfg.planetBig],
        [uniforms.uPlanetMid, cfg.planetMid],
        [uniforms.uPlanetSmall, cfg.planetSmall],
      ] as const) {
        u.value.set((ax0 + ax1) / 2, 1 - (ay0 + ay1) / 2, (ax1 - ax0) / 2, (ay1 - ay0) / 2);
      }
      uniforms.uStormAt.value.set(cfg.stormAt[0], 1 - cfg.stormAt[1]);
      uniforms.uCrystalAt.value.set(cfg.crystalAt[0], 1 - cfg.crystalAt[1]);
      uniforms.uVisorAt.value.set(cfg.visorAt[0], 1 - cfg.visorAt[1]);
      uniforms.uNightLights.value = cfg.nightLights * fx;
      uniforms.uPlanetGlow.value = cfg.planetGlow * fx;
      uniforms.uSupernova.value = cfg.supernova * fx;
      uniforms.uCrystalBreath.value = cfg.crystalBreath * fx;
      uniforms.uCrystalPulse.value = cfg.crystalPulse * fx;
      uniforms.uAurora.value = cfg.aurora * fx;
      uniforms.uRingFlow.value = cfg.ringFlow * fx;
      uniforms.uRingPulse.value = cfg.ringPulse * fx;
      uniforms.uRingSize.value = cfg.ringSize;
      uniforms.uMeteors.value = cfg.meteors * fx;
      uniforms.uHomeAt.value.set(cfg.homeAt[0], 1 - cfg.homeAt[1]);
      // Without a background layer there's nothing to show behind the car.
      uniforms.uHover.value = tex.bg ? cfg.hover * fx : 0;
      if (cfg.hover > 0) {
        touch.updateCar(dt, now, offset, cfg);
        const { car } = touch;
        const [ax0, ay0, ax1, ay1] = cfg.carArea;
        uniforms.uCarArea.value.set((ax0 + ax1) / 2, 1 - (ay0 + ay1) / 2, (ax1 - ax0) / 2, (ay1 - ay0) / 2);
        uniforms.uCar.value.set(car.x, car.y, car.roll, car.grow);
        uniforms.uDrive.value.set(car.engine, car.headlights, car.charge * cfg.boost, car.boost * cfg.boost);
        uniforms.uPaint.value.set(car.paintFrom, car.paint, car.spread, car.direction);
        uniforms.uCarLights.value.forEach((v, i) => v.set(cfg.carLights[i * 2], 1 - cfg.carLights[i * 2 + 1]));
      }
      offsetRef.current = { x: offset.x, y: offset.y };
      uniforms.uStress.value = stressRef.current ? 1 : 0;

      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      geometry.dispose();
      wipeTexture.dispose();
      material?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [motion, touch]);

  // ---- Textures: reload when the wallpaper changes ----
  useEffect(() => {
    let cancelled = false;
    const loader = new THREE.TextureLoader();

    Promise.all([
      loader.loadAsync(imageUrl),
      loader.loadAsync(depthUrl),
      // Optional: without it the gaps stretch, as before.
      bgUrl ? loader.loadAsync(bgUrl).catch(() => null) : Promise.resolve(null),
    ])
      .then(([image, depth, bg]) => {
        if (cancelled) {
          image.dispose();
          depth.dispose();
          bg?.dispose();
          return;
        }
        // Colour values go straight through, untouched: same as a plain GLES texture on Android.
        image.colorSpace = THREE.NoColorSpace;
        image.minFilter = THREE.LinearMipmapLinearFilter;
        depth.colorSpace = THREE.NoColorSpace;
        depth.minFilter = THREE.LinearFilter;
        depth.generateMipmaps = false;
        if (bg) {
          bg.colorSpace = THREE.NoColorSpace;
          bg.minFilter = THREE.LinearMipmapLinearFilter;
        }

        const old = texturesRef.current;
        const blur = makeBlurTexture(image.image as HTMLImageElement);
        texturesRef.current = { image, depth, blur, bg, aspect: imageAspect };
        touch.reset(); // a lantern put out, or an outage, stays with its own wallpaper
        shownAtRef.current = performance.now(); // play the unlock zoom for each new wallpaper
        old?.image.dispose();
        old?.blur.dispose();
        old?.depth.dispose();
        old?.bg?.dispose();
        setLoaded({ url: imageUrl });
      })
      .catch((e) => {
        console.error("DepthViewer: could not load", imageUrl, e);
        if (!cancelled) setLoaded({ url: imageUrl, error: "Could not load this wallpaper." });
      });

    return () => {
      cancelled = true;
    };
  }, [imageUrl, depthUrl, bgUrl, imageAspect, touch]);

  // ---- Video loop: plays in place of the image once it has a frame ----
  useEffect(() => {
    if (!loopUrl) return;
    const video = document.createElement("video");
    video.muted = true; // muted autoplay is allowed by every browser
    video.loop = true;
    video.playsInline = true;
    video.crossOrigin = "anonymous";
    video.preload = "auto";
    video.src = loopUrl;
    const entry: VideoLoop = { video, texture: null };
    const onFrame = () => {
      if (entry.texture) return;
      const texture = new THREE.VideoTexture(video);
      texture.colorSpace = THREE.NoColorSpace; // bytes as they are, like the image
      texture.minFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      entry.texture = texture;
    };
    video.addEventListener("loadeddata", onFrame);
    videoRef.current = entry;
    if (!pausedRef.current) video.play().catch(() => {}); // blocked or broken: the still stays
    return () => {
      video.removeEventListener("loadeddata", onFrame);
      video.pause();
      video.removeAttribute("src");
      video.load(); // stops the download
      entry.texture?.dispose();
      if (videoRef.current === entry) videoRef.current = null;
    };
  }, [loopUrl]);

  // The video pauses with the drawing (off screen: no decoding, no battery).
  useEffect(() => {
    const video = videoRef.current?.video;
    if (!video) return;
    if (paused) video.pause();
    else video.play().catch(() => {});
  }, [paused, loopUrl]);

  // Free the last textures on unmount.
  useEffect(
    () => () => {
      texturesRef.current?.image.dispose();
      texturesRef.current?.blur.dispose();
      texturesRef.current?.depth.dispose();
      texturesRef.current?.bg?.dispose();
      texturesRef.current = null;
    },
    [],
  );

  // ---- Touch: frost, fireworks, mist, drone, overcharge, lantern, puddles, car and the touch channels' effects (finger, or the mouse with its button down) ----
  const touchPoint = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const sx = (e.clientX - r.left) / r.width;
    const sy = (e.clientY - r.top) / r.height;
    const offset = offsetRef.current; // as it is now, also when a tap is used later
    return {
      screen: { x: sx, y: (sy * r.height) / r.width },
      at: (depth: number) => touchToImage(sx, sy, depth, offset, r.width / r.height, imageAspect, config),
    };
  };
  const interactions =
    hasTouch(config)
      ? {
          onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId); // the release arrives even outside
            const { screen, at } = touchPoint(e);
            touch.down(screen, at, config, performance.now());
          },
          onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
            if (!e.isPrimary || !(e.buttons & 1)) return;
            const { screen, at } = touchPoint(e);
            touch.move(screen, at, config);
          },
          onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
            if (!e.isPrimary) return;
            touch.up(performance.now());
          },
          onPointerCancel: () => touch.cancel(),
        }
      : null;

  return (
    <div className={`overflow-hidden bg-black ${className ?? "relative"}`} {...interactions}>
      {/* three.js owns this element's children; React leaves it alone. */}
      <div ref={containerRef} className="absolute inset-0" />
      {(loading || error) && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-white/60">
          {error ?? "Loading…"}
        </div>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DepthViewer from "@/components/DepthViewer";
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

type MotionSource = "pointer" | "gyro" | "needs-permission" | "no-https";

/** iOS Safari: motion sensors need an explicit permission request from a tap. */
type WithPermission<T> = T & { requestPermission?: () => Promise<"granted" | "denied"> };
const needsPermission = () =>
  typeof (DeviceMotionEvent as WithPermission<typeof DeviceMotionEvent>).requestPermission === "function" ||
  typeof (DeviceOrientationEvent as WithPermission<typeof DeviceOrientationEvent>).requestPermission === "function";

/** config.json as exported: rounded so the numbers are easy to read and copy. */
const toExportJson = (c: WallpaperConfig) =>
  JSON.stringify(
    {
      movement: +c.movement.toFixed(3),
      zoom: +c.zoom.toFixed(3),
      smoothing: +c.smoothing.toFixed(2),
      autoSway: c.autoSway,
      vertical: +c.vertical.toFixed(2),
      sensitivity: +c.sensitivity.toFixed(2),
      sheen: +c.sheen.toFixed(2),
      glow: +c.glow.toFixed(2),
      fog: +c.fog.toFixed(2),
      rain: +c.rain.toFixed(2),
      surf: +c.surf.toFixed(2),
      sparkle: +c.sparkle.toFixed(2),
      leaves: +c.leaves.toFixed(2),
      fireflies: +c.fireflies.toFixed(2),
      stars: +c.stars.toFixed(2),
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

type EffectKey = "sheen" | "glow" | "fog" | "rain" | "surf" | "sparkle" | "leaves" | "fireflies" | "stars";

/** Effect sliders (0..1): config key, label, and what it does (shown on hover). */
const EFFECTS: { key: EffectKey; label: string; help: string }[] = [
  { key: "sheen", label: "Light sweep", help: "A band of light on near objects that follows the tilt" },
  { key: "glow", label: "Neon glow", help: "Bright neon lights slowly pulse" },
  { key: "fog", label: "Fog", help: "Haze drifting through the far distance" },
  { key: "rain", label: "Rain", help: "Rain streaks, hidden behind near objects" },
  { key: "surf", label: "Incoming waves", help: "Bands of light roll in over glowing water, far to near" },
  { key: "sparkle", label: "Sparkle", help: "Glints twinkle and drift on glowing water" },
  { key: "leaves", label: "Falling leaves", help: "Autumn leaves tumble down at three depths, behind near objects" },
  { key: "fireflies", label: "Fireflies", help: "Glowing dots wander and blink, brighter in the shadows" },
  { key: "stars", label: "Stars", help: "Stars in the dark sky twinkle, and a shooting star crosses every 8 s" },
];

export default function PreviewClient({ packs }: { packs: PackInfo[] }) {
  const [motion] = useState(() => new MotionController());
  const [activeId, setActiveId] = useState(packs[0]?.id ?? "");
  const [configs, setConfigs] = useState<Record<string, WallpaperConfig>>({});
  const [defaults, setDefaults] = useState<Record<string, WallpaperConfig>>({});
  const [showDepth, setShowDepth] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [cleanView, setCleanView] = useState(false);
  const [source, setSource] = useState<MotionSource>("pointer");
  const [copied, setCopied] = useState(false);
  const [cleanHint, setCleanHint] = useState(false);
  const [replayToken, setReplayToken] = useState(0);
  /** Stress test: tint stretched pixels, and optionally hold the tilt at full left/right. */
  const [stress, setStress] = useState(false);
  const [hold, setHold] = useState<Hold>("live");
  /** Animated effects (glow, fog, rain, surf, sparkle, leaves, fireflies, stars) off: frames that don't depend on time. */
  const [noFx, setNoFx] = useState(false);
  /** Screen shape the wallpaper is framed for (desktop only: a phone uses its own screen). */
  const [deviceId, setDeviceId] = useState<DeviceId>("9x20");
  const [lockOverlay, setLockOverlay] = useState(false);
  const [showSafeZone, setShowSafeZone] = useState(false);
  /** What dragging on the crop map does: move the focus point, or draw the subject box. */
  const [mapMode, setMapMode] = useState<"focus" | "subject">("focus");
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
  // clean=1 (no UI: used to render the reference frames for Android).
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
      if (q.get("clean") === "1") setCleanView(true);
    });
  }, [packs]);

  const active = packs.find((p) => p.id === activeId) ?? packs[0];
  const stored = active ? configs[active.id] : undefined;
  // Over the defaults again: state kept from before a key was added (Fast Refresh) lacks it.
  const config = useMemo(() => ({ ...DEFAULT_CONFIG, ...stored }), [stored]);
  const files = active ? packFiles(active.id) : null;
  const depthSamples = useDepthSamples(files?.depth);
  // Stress test numbers from the depth map (lib/stretch.ts).
  const grid = useMemo(() => depthSamples && depthGrid(depthSamples.data, depthSamples.w, depthSamples.h), [depthSamples]);
  const stretched = useMemo(() => grid && stretchShare(grid, config.movement, config.vertical), [grid, config.movement, config.vertical]);
  const safeMove = useMemo(() => grid && safeMovement(grid, config.vertical), [grid, config.vertical]);

  // ---- Load each pack's config.json the first time it's shown ----
  useEffect(() => {
    if (!active || configs[active.id]) return;
    const id = active.id;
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

  // ---- Gyroscope ----
  const gyroStarted = useRef(false);
  const startGyro = useCallback(() => {
    if (gyroStarted.current) return;
    gyroStarted.current = true;
    let seen = false;
    const markSeen = () => {
      if (!seen) {
        seen = true;
        setSource("gyro");
      }
    };

    // Main input: gyroscope rotation speed. Smooth at any holding angle.
    let lastStamp: number | null = null;
    window.addEventListener("devicemotion", (e) => {
      const rate = e.rotationRate;
      if (rate?.beta == null || rate.gamma == null) return; // no gyroscope, or a desktop's empty event
      const dt = lastStamp === null ? 1 / 60 : Math.min(Math.max((e.timeStamp - lastStamp) / 1000, 0), 0.1);
      lastStamp = e.timeStamp;
      motion.setRotationRate(rate.beta, rate.gamma, dt, performance.now());
      markSeen();
    });

    // Fallback for phones without a gyroscope: absolute tilt angles.
    // (Ignored by MotionController once gyroscope data arrives.)
    window.addEventListener("deviceorientation", (e) => {
      if (e.beta == null || e.gamma == null) return; // desktops fire empty events
      motion.setOrientation(e.beta, e.gamma);
      markSeen();
    });
  }, [motion]);

  useEffect(() => {
    if (typeof DeviceMotionEvent === "undefined" || typeof DeviceOrientationEvent === "undefined") return;
    // Browsers only give motion sensor data to HTTPS pages (localhost is allowed).
    if (!window.isSecureContext) {
      queueMicrotask(() => setSource("no-https"));
      return;
    }
    // Android Chrome sends data without a prompt. iOS (and some newer browsers) expose
    // requestPermission() and send nothing until it's granted from a tap: offer the
    // button only if no data has arrived after a moment.
    startGyro();
    if (!needsPermission()) return;
    if (!window.matchMedia("(pointer: coarse)").matches) return; // desktop: the mouse drives it
    const timer = setTimeout(() => {
      if (!motion.hasGyro) setSource("needs-permission");
    }, 1000);
    return () => clearTimeout(timer);
  }, [startGyro, motion]);

  const requestMotionPermission = async () => {
    try {
      // Both prompts must come from this tap. The listeners are already attached and
      // start receiving data once granted.
      const motionResult = await (DeviceMotionEvent as WithPermission<typeof DeviceMotionEvent>).requestPermission?.();
      const orientResult = await (DeviceOrientationEvent as WithPermission<typeof DeviceOrientationEvent>).requestPermission?.();
      if (motionResult !== "granted" && orientResult !== "granted") setSource("pointer");
    } catch {
      setSource("pointer");
    }
  };

  // ---- Mouse (desktop): position across the whole window ----
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || motion.hasGyro) return;
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = -((e.clientY / window.innerHeight) * 2 - 1);
      motion.setPointer(x, y, performance.now());
    };
    const onLeave = () => motion.releasePointer();
    window.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [motion]);

  // ---- Touch drag on the wallpaper: fallback when there's no gyroscope ----
  const onTouchMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" || motion.hasGyro) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1;
    const y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    motion.setPointer(x, y, performance.now());
  };
  const onTouchEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") motion.releasePointer();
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
  const imageAspect = active.width / active.height;
  const crop = cropWindow(screenAspect, imageAspect, config);
  const zone = safeZone(imageAspect, config);
  const [sx0, sy0, sx1, sy1] = config.subject;
  const subjectRect: Rect = { x: sx0, y: sy0, w: sx1 - sx0, h: sy1 - sy0 };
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
        onPointerMove={onTouchMove}
        onPointerUp={onTouchEnd}
        onPointerCancel={onTouchEnd}
        onClick={() => cleanView && setCleanView(false)}
      >
        <DepthViewer
          className="absolute inset-0"
          imageUrl={files.image}
          depthUrl={files.depth}
          imageAspect={imageAspect}
          config={noFx ? { ...config, glow: 0, fog: 0, rain: 0, surf: 0, sparkle: 0, leaves: 0, fireflies: 0, stars: 0 } : config}
          motion={motion}
          showDepth={showDepth}
          stress={stress}
          tiltOverride={HOLDS[hold]}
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
              Tap the wallpaper to show controls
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
          <h1 className="text-base font-semibold">Depth Wallpaper Preview</h1>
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
                    <img src={packFiles(p.id).thumb} alt={p.title} className="h-full w-full object-cover" />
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
                  onFocus={(focusX, focusY) => updateConfig({ focusX, focusY })}
                  onSubject={(subject) => {
                    updateConfig({ subject });
                    setMapMode("focus");
                  }}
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
                      onClick={() => updateConfig({ movement: safeMove, zoom: Math.max(config.zoom, minZoom(safeMove)) })}
                      className="mt-1 underline hover:text-white"
                    >
                      Use {safeMove.toFixed(3)}
                      {minZoom(safeMove) > config.zoom ? ` (and Zoom ${minZoom(safeMove).toFixed(3)})` : ""}
                    </button>
                  )}
                </div>
              )}
            </Section>
            </div>
            <div className="xl:col-start-2 xl:row-span-2 xl:row-start-1 2xl:col-start-3 2xl:row-span-1">
            <Section title="Effects">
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
              <p className="text-xs text-white/40" title="Glow, fog, rain, waves, sparkle, leaves, fireflies and stars animate all the time, so they use more battery on a phone.">
                0 = off.
              </p>
            </Section>

            <Section title="config.json">
              <div className="flex flex-wrap gap-2">
                <PanelButton onClick={copyConfig}>{copied ? "Copied!" : "Copy"}</PanelButton>
                <PanelButton onClick={downloadConfig}>Export config</PanelButton>
                <PanelButton
                  onClick={() => defaults[active.id] && updateConfig(defaults[active.id])}
                  disabled={isDefault}
                >
                  Reset
                </PanelButton>
              </div>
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
                <a className="underline text-white/70 hover:text-white" href={files.config} download={`${active.id}-config.json`}>config.json (saved)</a>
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
  mode: "focus" | "subject";
  onFocus: (x: number, y: number) => void;
  onSubject: (box: [number, number, number, number]) => void;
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
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = uvAt(e);
    if (props.mode === "subject") setDrawing({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
    else props.onFocus(p.x, p.y);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.buttons) return;
    const p = uvAt(e);
    if (props.mode === "subject") setDrawing((d) => d && { ...d, x1: p.x, y1: p.y });
    else props.onFocus(p.x, p.y);
  };
  const onUp = () => {
    if (!drawing) return;
    const box: [number, number, number, number] = [
      Math.min(drawing.x0, drawing.x1),
      Math.min(drawing.y0, drawing.y1),
      Math.max(drawing.x0, drawing.x1),
      Math.max(drawing.y0, drawing.y1),
    ];
    setDrawing(null);
    if (box[2] - box[0] > 0.02 && box[3] - box[1] > 0.02) props.onSubject(box);
  };
  const shownSubject: Rect | null = drawing
    ? {
        x: Math.min(drawing.x0, drawing.x1),
        y: Math.min(drawing.y0, drawing.y1),
        w: Math.abs(drawing.x1 - drawing.x0),
        h: Math.abs(drawing.y1 - drawing.y0),
      }
    : subject;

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
      </svg>
      {/* Where the crop is centred, and the requested focus point if it had to be clamped. */}
      <Dot x={centerAt.x} y={centerAt.y} className="bg-white" />
      {props.crop.clamped && <Dot x={focusAt.x} y={focusAt.y} className="bg-amber-300/80" />}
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

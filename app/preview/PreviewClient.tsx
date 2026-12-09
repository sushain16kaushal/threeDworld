"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import DepthViewer from "@/components/DepthViewer";
import { DEFAULT_CONFIG, MotionController, edgeCheck, type WallpaperConfig } from "@/lib/motion";
import { packFiles, type PackInfo } from "@/lib/packs";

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
      sheen: +c.sheen.toFixed(2),
      glow: +c.glow.toFixed(2),
      fog: +c.fog.toFixed(2),
      rain: +c.rain.toFixed(2),
      surf: +c.surf.toFixed(2),
      sparkle: +c.sparkle.toFixed(2),
      unlockZoom: +c.unlockZoom.toFixed(2),
    },
    null,
    2,
  );

type EffectKey = "sheen" | "glow" | "fog" | "rain" | "surf" | "sparkle";

/** Effect sliders (0..1): config key, label, and what it does (shown on hover). */
const EFFECTS: { key: EffectKey; label: string; help: string }[] = [
  { key: "sheen", label: "Light sweep", help: "A band of light on near objects that follows the tilt" },
  { key: "glow", label: "Neon glow", help: "Bright neon lights slowly pulse" },
  { key: "fog", label: "Fog", help: "Haze drifting through the far distance" },
  { key: "rain", label: "Rain", help: "Rain streaks, hidden behind near objects" },
  { key: "surf", label: "Incoming waves", help: "Bands of light roll in over glowing water, far to near" },
  { key: "sparkle", label: "Sparkle", help: "Glints twinkle and drift on glowing water" },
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

  const active = packs.find((p) => p.id === activeId) ?? packs[0];
  const config = (active && configs[active.id]) ?? DEFAULT_CONFIG;
  const files = active ? packFiles(active.id) : null;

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
  const isDefault = defaults[active.id] && toExportJson(defaults[active.id]) === exportJson;

  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden bg-neutral-950 text-white md:flex-row md:items-center md:justify-center md:gap-6 md:p-6 lg:gap-10 2xl:gap-16">
      {/* ---------- Wallpaper ---------- */}
      <div
        className="relative flex-1 touch-none select-none md:aspect-9/16 md:h-full md:max-h-225 md:flex-none 2xl:max-h-300 md:overflow-hidden md:rounded-4xl md:ring-1 md:ring-white/10"
        onPointerMove={onTouchMove}
        onPointerUp={onTouchEnd}
        onPointerCancel={onTouchEnd}
        onClick={() => cleanView && setCleanView(false)}
      >
        <DepthViewer
          className="absolute inset-0"
          imageUrl={files.image}
          depthUrl={files.depth}
          imageAspect={active.width / active.height}
          config={config}
          motion={motion}
          showDepth={showDepth}
          replayToken={replayToken}
        />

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

            </div>
            <div className="xl:col-start-1 xl:row-start-2 2xl:col-start-2 2xl:row-start-1">
            <Section title="Settings">
              <Slider
                label="Movement"
                value={config.movement}
                min={0}
                max={0.1}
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
              <p className="text-xs text-white/40" title="Glow, fog, rain, waves and sparkle animate all the time, so they use more battery on a phone.">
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

function PanelButton(props: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={props.onClick}
      disabled={props.disabled}
      className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20 disabled:opacity-40"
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

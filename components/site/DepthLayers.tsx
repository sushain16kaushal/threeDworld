"use client";

import { useEffect, useRef, useState } from "react";
import PhoneViewer from "@/components/site/PhoneViewer";
import { previewDepthUrl, previewImageUrl, type SiteWallpaper } from "@/lib/site";

/**
 * "How it works", shown instead of told: the wallpaper as a stack of its depth layers.
 *
 * The layers come from the wallpaper's own depth map (white = near): the browser cuts the image
 * into bands of depth on canvases. The section scrolls like the rest of the page (no pinning):
 * the stack opens up as it reaches the middle of the screen and closes again as it leaves.
 * The mouse (or tilting an Android phone) turns the stack in 3D.
 *
 * Hovering (or tapping) a layer's chip or label brings that layer forward. Labels sit beside the
 * stack with a line to their layer, like an exploded diagram. "Live wallpaper" closes the layers
 * into one picture and swaps in the real live preview: explain first, then show the result.
 *
 * Continuous motion goes through CSS variables set in one animation frame loop, never React state:
 *   --s       how far the layers are spread (0 = one flat picture, 1 = fully apart)
 *   --mx/--my where the pointer is, -1..1, eased
 * With reduced motion the stack just sits half open and does not follow the pointer.
 */

/** Colors are all 4.5:1 or more on the page's cream, since the labels use them for text. */
const LAYERS = [
  { name: "Far", sub: "Far, moves least", label: "Background layer", color: "#3c6e8f" },
  { name: "Middle", sub: "Moves a little", label: "Middle layer", color: "#4d6a3e" },
  { name: "Near", sub: "Moves more", label: "Foreground layer", color: "#b13c0b" },
  { name: "Closest", sub: "Nearest, moves most", label: "Closest layer", color: "#161412" },
];
/** Depth quantiles where each layer starts: the nearest 50%, 25% and 10% of the picture. */
const CUTS = [0.5, 0.75, 0.9];
const FEATHER = 0.035; // soft edges between layers, in depth units
const WIDTH = 640; // px of the canvases; ImageKit resizes both files to this
/** Always this open, so the layers show even before scrolling does anything. */
const MIN_SPREAD = 0.3;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp1 = (v: number) => Math.min(1, Math.max(-1, v));

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // needed to read pixels (ImageKit allows any origin)
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Push-pull hole filling: halve the image again and again, averaging only the pixels that are
 * there (weight > 0), then come back up, letting each level fill its missing parts from the
 * smoother level above. Gives a soft, seamless fill. Returns, per pixel, the fill color (RGB)
 * from the level above, which the caller blends with the original by weight.
 */
function pushPullFill(rgba: Uint8ClampedArray, weight: Float32Array, w0: number, h0: number) {
  type Level = { w: number; h: number; c: Float32Array; a: Float32Array };
  // Level 0: color premultiplied by weight.
  const c0 = new Float32Array(w0 * h0 * 3);
  for (let i = 0; i < w0 * h0; i++) for (let k = 0; k < 3; k++) c0[i * 3 + k] = rgba[i * 4 + k] * weight[i];
  const levels: Level[] = [{ w: w0, h: h0, c: c0, a: weight }];

  // Push: average 2×2 blocks down to a single pixel.
  while (levels.at(-1)!.w > 1 || levels.at(-1)!.h > 1) {
    const L = levels.at(-1)!;
    const w = Math.ceil(L.w / 2);
    const h = Math.ceil(L.h / 2);
    const c = new Float32Array(w * h * 3);
    const a = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const j = y * w + x;
        for (let dy = 0; dy < 2; dy++)
          for (let dx = 0; dx < 2; dx++) {
            const sx = x * 2 + dx;
            const sy = y * 2 + dy;
            if (sx >= L.w || sy >= L.h) continue;
            const i = sy * L.w + sx;
            a[j] += L.a[i];
            for (let k = 0; k < 3; k++) c[j * 3 + k] += L.c[i * 3 + k];
          }
        // Average color of the pixels that are there; one real pixel is enough to count fully.
        // (Plain averaging would wash every hole out to the picture's overall mean color.)
        const sum = a[j];
        a[j] = Math.min(1, sum);
        for (let k = 0; k < 3; k++) c[j * 3 + k] = sum > 0 ? (c[j * 3 + k] / sum) * a[j] : 0;
      }
    levels.push({ w, h, c, a });
  }

  // Pull: the top level's color, then each level = its own pixels + the rest from above.
  const top = levels.at(-1)!;
  let color = new Float32Array(3);
  for (let k = 0; k < 3; k++) color[k] = top.a[0] > 0 ? top.c[k] / top.a[0] : 0;
  let fill = color;
  for (let l = levels.length - 2; l >= 0; l--) {
    const L = levels[l];
    const U = levels[l + 1];
    const up = new Float32Array(L.w * L.h * 3);
    const next = new Float32Array(L.w * L.h * 3);
    for (let y = 0; y < L.h; y++)
      for (let x = 0; x < L.w; x++) {
        // Bilinear sample of the level above.
        const fx = Math.min(U.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
        const fy = Math.min(U.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const x1 = Math.min(U.w - 1, x0 + 1);
        const y1 = Math.min(U.h - 1, y0 + 1);
        const tx = fx - x0;
        const ty = fy - y0;
        const j = y * L.w + x;
        for (let k = 0; k < 3; k++) {
          const v =
            (color[(y0 * U.w + x0) * 3 + k] * (1 - tx) + color[(y0 * U.w + x1) * 3 + k] * tx) * (1 - ty) +
            (color[(y1 * U.w + x0) * 3 + k] * (1 - tx) + color[(y1 * U.w + x1) * 3 + k] * tx) * ty;
          up[j * 3 + k] = v;
          next[j * 3 + k] = L.c[j * 3 + k] + (1 - L.a[j]) * v;
        }
      }
    color = next;
    fill = up;
  }
  return fill;
}

/**
 * Cuts the image into LAYERS.length canvases by depth. Layer 0 is the whole picture; where the
 * nearer layers were lifted out it is filled with the colors of the background around them, so
 * no cut-out silhouette is left behind.
 */
async function buildLayers(wallpaper: SiteWallpaper, canvases: HTMLCanvasElement[]) {
  const [image, depth] = await Promise.all([
    loadImage(previewImageUrl(wallpaper.imageUrl, WIDTH)),
    loadImage(previewDepthUrl(wallpaper.depthUrl, WIDTH)),
  ]);
  const w = WIDTH;
  const h = Math.round((WIDTH * wallpaper.height) / wallpaper.width);
  const n = w * h;

  const canvas2d = () => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return { c, ctx: c.getContext("2d", { willReadFrequently: true })! };
  };
  const read = (src: HTMLImageElement) => {
    const { ctx } = canvas2d();
    ctx.drawImage(src, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const rgb = read(image);
  const d = read(depth);

  // Depth per pixel (0..1) and the cut points at the chosen quantiles.
  const z = new Float32Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const v = d[i * 4];
    z[i] = v / 255;
    hist[v]++;
  }
  const cuts = CUTS.map((q) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= q * n) return v / 255;
    }
    return 1;
  });
  const band = (layer: number, depthValue: number) => {
    const lo = layer === 0 ? -1 : cuts[layer - 1];
    const hi = layer < cuts.length ? cuts[layer] : 2;
    return smooth(lo - FEATHER, lo + FEATHER, depthValue) * (1 - smooth(hi - FEATHER, hi + FEATHER, depthValue));
  };

  // Fill for the holes in the back layer: the background's colors spread smoothly into them.
  const farWeight = new Float32Array(n);
  for (let i = 0; i < n; i++) farWeight[i] = band(0, z[i]);
  const fill = pushPullFill(rgb, farWeight, w, h);

  canvases.forEach((canvas, layer) => {
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    const out = ctx.createImageData(w, h);
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      const a = band(layer, z[i]); // how much of this pixel belongs to this layer
      if (layer === 0) {
        // Keep every pixel (no holes): background as is, the rest filled in, a touch darker.
        for (let c = 0; c < 3; c++) out.data[p + c] = rgb[p + c] * a + fill[i * 3 + c] * 0.85 * (1 - a);
        out.data[p + 3] = 255;
      } else {
        out.data[p] = rgb[p];
        out.data[p + 1] = rgb[p + 1];
        out.data[p + 2] = rgb[p + 2];
        out.data[p + 3] = 255 * a;
      }
    }
    ctx.putImageData(out, 0, 0);
  });
}

type Mode = "layers" | "live";

/** Where each layer's callout line meets its right edge, as a fraction of its height. */
const ANCHOR_Y = [0.18, 0.36, 0.54, 0.72];

export default function DepthLayers({ wallpaper }: { wallpaper: SiteWallpaper }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<HTMLCanvasElement[]>([]);
  const anchorRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const labelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lineRefs = useRef<(SVGLineElement | null)[]>([]);
  const [ready, setReady] = useState(false);
  /** The layer brought forward by hovering (or tapping) its chip or label. */
  const [focus, setFocus] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>("layers");
  // The frame loop reads these without re-subscribing.
  const live = useRef({ focus, mode });
  useEffect(() => {
    live.current = { focus, mode };
  }, [focus, mode]);

  // Build the layers once the section is close to the screen.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let cancelled = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        buildLayers(wallpaper, canvasRefs.current)
          .then(() => !cancelled && setReady(true))
          .catch((e) => console.error("DepthLayers:", e));
      },
      { rootMargin: "600px" },
    );
    observer.observe(root);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [wallpaper]);

  // One frame loop, only while the section is on screen: scroll + pointer + focus + mode → --s,
  // --mx, --my, and the callout labels follow their layers.
  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wide = window.matchMedia("(min-width: 1024px)");

    const target = { x: 0, y: 0 };
    const eased = { s: MIN_SPREAD, x: 0, y: 0 };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = root.getBoundingClientRect();
      target.x = clamp1((e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2));
      target.y = clamp1((e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2));
    };
    // Android phones report tilt without asking; iPhones need a permission prompt, so they just scroll.
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      target.x = clamp1(e.gamma / 25);
      target.y = clamp1((e.beta - 45) / 25);
    };

    const last = new Map<string, string>();
    /** Sets a style or attribute only when it changed (most frames nothing moves). */
    const put = (key: string, value: string, apply: (v: string) => void) => {
      if (last.get(key) !== value) {
        last.set(key, value);
        apply(value);
      }
    };

    let frame = 0;
    const tick = () => {
      const { focus: f, mode: m } = live.current;
      const r = root.getBoundingClientRect();
      // 1 when the section's middle is at the screen's middle, falling off over 60% of a screen.
      const off = Math.abs(r.top + r.height / 2 - window.innerHeight / 2) / (window.innerHeight * 0.6);
      const scrollOpen = MIN_SPREAD + (1 - MIN_SPREAD) * (1 - smooth(0, 1, off));
      // Live: everything closes into one flat picture. Reduced motion: a fixed half-open stack.
      const sTarget = m === "live" ? 0 : reduced ? 0.6 : Math.max(scrollOpen, f != null ? 0.85 : 0);
      const k = reduced ? 1 : 0.12;
      eased.s += (sTarget - eased.s) * k;
      eased.x += ((m === "live" || reduced ? 0 : target.x) - eased.x) * (reduced ? 1 : 0.08);
      eased.y += ((m === "live" || reduced ? 0 : target.y) - eased.y) * (reduced ? 1 : 0.08);
      put("s", eased.s.toFixed(3), (v) => root.style.setProperty("--s", v));
      put("x", eased.x.toFixed(3), (v) => root.style.setProperty("--mx", v));
      put("y", eased.y.toFixed(3), (v) => root.style.setProperty("--my", v));

      // Callouts (lg+): each label sits in a column right of the stack, level with its layer's anchor dot.
      if (wide.matches) {
        const base = stage.getBoundingClientRect();
        const points = anchorRefs.current.map((a) => {
          const p = a!.getBoundingClientRect();
          return { x: p.left + p.width / 2 - base.left, y: p.top + p.height / 2 - base.top };
        });
        const column = Math.max(...points.map((p) => p.x)) + 36;
        points.forEach((p, i) => {
          const label = labelRefs.current[i];
          const line = lineRefs.current[i];
          if (!label || !line) return;
          const y = Math.round(p.y);
          put(`l${i}`, `translate(${Math.round(column)}px, ${y}px) translateY(-50%)`, (v) => (label.style.transform = v));
          put(`a${i}`, `${p.x.toFixed(1)},${y},${(column - 6).toFixed(1)}`, () => {
            line.setAttribute("x1", p.x.toFixed(1));
            line.setAttribute("y1", String(y));
            line.setAttribute("x2", (column - 6).toFixed(1));
            line.setAttribute("y2", String(y));
          });
        });
      }
      frame = requestAnimationFrame(tick);
    };
    const visible = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(tick);
    });
    visible.observe(root);
    if (!reduced) {
      window.addEventListener("pointermove", onPointer, { passive: true });
      window.addEventListener("deviceorientation", onTilt);
    }
    return () => {
      cancelAnimationFrame(frame);
      visible.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("deviceorientation", onTilt);
    };
  }, []);

  /** Hover or keyboard focus brings a layer forward; a tap toggles it (touch has no hover). */
  const focusProps = (i: number) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setFocus(i),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === "mouse" && setFocus(null),
    // Keyboard only: a tap also focuses the button, and its click below does the toggling.
    onFocus: (e: React.FocusEvent) => e.currentTarget.matches(":focus-visible") && setFocus(i),
    onBlur: () => setFocus(null),
    onClick: (e: React.MouseEvent) => {
      if ((e.nativeEvent as PointerEvent).pointerType !== "mouse") setFocus((f) => (f === i ? null : i));
    },
    "aria-pressed": focus === i,
  });
  const isLive = mode === "live";
  const dimmed = (i: number) => focus != null && focus !== i;

  return (
    <div
      ref={rootRef}
      className="grid items-center gap-x-12 gap-y-8 py-[clamp(1rem,3vw,3rem)] [--mx:0] [--my:0] [--s:0.3] lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]"
    >
      <div>
        <h2 className="font-serif text-fluid-h2 leading-tight font-bold tracking-[-0.015em] text-ink">
          How depth <span className="text-rust">works.</span>
        </h2>
        <p className="mt-4 max-w-[46ch] text-fluid-lg leading-relaxed text-body">
          A single image is split into layers using its depth map. As you tilt your phone, each layer moves at a
          different speed, so near things shift more than far ones and the scene feels deep.
        </p>
        <div className="mt-6 flex gap-1 sm:flex-wrap sm:gap-2" role="group" aria-label="Layers">
          {LAYERS.map((l, i) => (
            <button
              key={l.name}
              type="button"
              disabled={isLive}
              {...focusProps(i)}
              className="flex min-h-11 items-center gap-2 rounded-[3px] border px-4 text-fluid-sm font-semibold text-ink transition disabled:opacity-40 max-sm:flex-auto max-sm:justify-center max-sm:gap-1.5 max-sm:px-1.5 max-sm:text-[clamp(0.8rem,3.8vw,1rem)]"
              style={{
                borderColor: focus === i ? l.color : "rgb(22 20 18 / 0.25)",
                background: focus === i ? `color-mix(in srgb, ${l.color} 14%, transparent)` : "transparent",
              }}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} />
              {l.name}
            </button>
          ))}
        </div>

        {/* Explain first, then show the result: the layers close into the real live wallpaper. */}
        <div className="mt-5 inline-flex border border-ink/25" role="group" aria-label="View">
          {(["layers", "live"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m);
                setFocus(null);
              }}
              className={`min-h-11 px-5 text-fluid-sm font-semibold transition ${
                mode === m ? "bg-rust text-white" : "text-ink hover:bg-cream-deep"
              }`}
            >
              {m === "layers" ? "Layers" : "Live wallpaper"}
            </button>
          ))}
        </div>

        <p className="mt-4 text-fluid-sm text-soft">
          <span className="[@media(pointer:coarse)]:hidden">
            {isLive ? "Move your mouse to look around" : "Move your mouse to turn the layers"}
          </span>
          <span className="hidden [@media(pointer:coarse)]:inline">
            {isLive ? "Tilt your phone to look around" : "Tap a layer above, or tilt your phone"}
          </span>
        </p>
      </div>

      {/* The stage: 3D stack (or the live wallpaper in its place), callout lines and labels. */}
      <div ref={stageRef} className="relative flex justify-center [perspective:1600px] lg:justify-start lg:pl-[6%]">
        <div
          className="relative h-[min(calc(100svh-var(--nav-h)-19rem),105vw)] lg:h-[min(calc(100svh-var(--nav-h)-9rem),52vw,720px)]"
          style={{ aspectRatio: `${wallpaper.width} / ${wallpaper.height}` }}
        >
          <div
            className={`absolute inset-0 transition-opacity duration-500 [transform-style:preserve-3d] [transform:translateX(calc(var(--s)*6%))_scale(calc(1_-_var(--s)*0.25))_rotateX(calc(var(--s)*10deg_-_var(--my)*10deg))_rotateY(calc(var(--s)*-26deg_+_var(--mx)*22deg))] ${
              isLive ? "delay-500" : ""
            }`}
            style={{ opacity: ready && !isLive ? 1 : 0 }}
            aria-hidden
          >
            {LAYERS.map((l, i) => (
              <div
                key={l.name}
                className="absolute inset-0 [transform-style:preserve-3d]"
                // Each layer further forward as the stack opens (changes every frame, no transition).
                style={{ transform: `translateZ(calc(var(--s) * ${i} * min(9vw, 7rem)))` }}
              >
                {/* Inner plane: the focused layer pops forward, the others fade back (eased, on change only). */}
                <div
                  className="absolute inset-0 rounded-[1.25rem] transition-[transform,opacity] duration-500 ease-out motion-reduce:transition-none"
                  style={{
                    transform: `translateZ(${focus === i ? "min(5vw, 4rem)" : "0px"})`,
                    opacity: dimmed(i) ? 0.22 : 1,
                    boxShadow: i === 0 ? "0 30px 60px -24px rgb(0 0 0 / 0.55)" : undefined,
                  }}
                >
                  <canvas
                    ref={(el) => {
                      if (el) canvasRefs.current[i] = el;
                    }}
                    className="h-full w-full rounded-[1.25rem]"
                  />
                  {/* Outline, glowing in the layer's color as the stack opens (fully when focused) */}
                  <span
                    className="pointer-events-none absolute inset-0 rounded-[1.25rem]"
                    style={{
                      opacity: focus === i ? 1 : "var(--s)",
                      boxShadow: `inset 0 0 0 ${focus === i ? 3 : 2}px ${i === 3 ? "#ffffff" : l.color}, 0 ${focus === i ? 18 : 10}px 30px -12px rgb(0 0 0 / 0.45)`,
                    }}
                  />
                  {/* Where the callout line meets the layer */}
                  <span
                    ref={(el) => {
                      anchorRefs.current[i] = el;
                    }}
                    className="absolute -right-1 hidden h-2 w-2 rounded-full lg:block"
                    style={{ top: `${ANCHOR_Y[i] * 100}%`, background: l.color, boxShadow: "0 0 0 2px #f6eee3", opacity: "var(--s)" }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Live: the real wallpaper, appearing once the layers have closed together. */}
          {isLive && (
            <div className="absolute inset-0 overflow-hidden rounded-[1.25rem] opacity-100 shadow-[0_30px_60px_-24px_rgb(0_0_0/0.55)] ring-1 ring-ink/20 transition-opacity delay-500 duration-500 starting:opacity-0">
              <PhoneViewer wallpaper={wallpaper} />
            </div>
          )}
        </div>

        {/* Callouts (lg+): positioned every frame by the loop above. */}
        <svg className={`pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible transition-opacity duration-300 lg:block ${isLive || !ready ? "opacity-0" : ""}`} aria-hidden>
          {LAYERS.map((l, i) => (
            <line
              key={l.name}
              ref={(el) => {
                lineRefs.current[i] = el;
              }}
              stroke={l.color}
              strokeWidth={focus === i ? 2 : 1.25}
              strokeDasharray={focus === i ? undefined : "4 4"}
              opacity={dimmed(i) ? 0.2 : 0.75}
            />
          ))}
        </svg>
        {LAYERS.map((l, i) => (
          <button
            key={l.name}
            type="button"
            tabIndex={-1} // the chips are the keyboard route; these mirror them for the mouse
            ref={(el) => {
              labelRefs.current[i] = el;
            }}
            {...focusProps(i)}
            className={`absolute top-0 left-0 hidden bg-cream/90 px-2 py-1 text-left text-fluid-sm leading-snug whitespace-nowrap transition-opacity duration-300 lg:block ${
              isLive || !ready ? "pointer-events-none opacity-0" : dimmed(i) ? "opacity-40" : ""
            }`}
          >
            <span className="block font-semibold" style={{ color: l.color }}>
              {l.label}
            </span>
            <span className="block text-soft">{l.sub}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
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
  /** Stop drawing (e.g. while scrolled off screen) to save battery. */
  paused?: boolean;
  /** Position + size of the viewer, e.g. "absolute inset-0". Default: "relative". */
  className?: string;
};

type Textures = { image: THREE.Texture; depth: THREE.Texture; blur: THREE.Texture; aspect: number };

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
  imageAspect,
  config,
  motion,
  showDepth = false,
  replayToken = 0,
  stress = false,
  tiltOverride = null,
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
  const texturesRef = useRef<Textures | null>(null);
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
  }, [config, showDepth, stress, tiltOverride, paused]);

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
    const uniforms = {
      uImage: { value: null as THREE.Texture | null },
      uDepth: { value: null as THREE.Texture | null },
      uBlur: { value: null as THREE.Texture | null },
      uOffset: { value: new THREE.Vector2() },
      uMovement: { value: 0 },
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
      uStress: { value: 0 },
    };
    let material: THREE.ShaderMaterial | null = null;
    let disposed = false;

    fetch(FRAGMENT_SHADER_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`shader ${r.status}`);
        return r.text();
      })
      .then((fragmentShader) => {
        if (disposed) return;
        material = new THREE.ShaderMaterial({ vertexShader: VERTEX_SHADER, fragmentShader, uniforms });
        scene.add(new THREE.Mesh(geometry, material));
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
      const live = motion.update(dt, now, cfg);
      const hold = tiltOverrideRef.current;
      const offset = hold ? { x: hold.x, y: hold.y * cfg.vertical } : live;
      const tex = texturesRef.current;
      if (!material || !tex) return;

      const { width, height } = renderer.domElement;
      const screenAspect = width / height;
      if (screenAspect > tex.aspect) uniforms.uCover.value.set(1, tex.aspect / screenAspect);
      else uniforms.uCover.value.set(screenAspect / tex.aspect, 1);

      uniforms.uImage.value = showDepthRef.current ? tex.depth : tex.image;
      uniforms.uDepth.value = tex.depth;
      uniforms.uBlur.value = tex.blur;
      uniforms.uOffset.value.set(offset.x, offset.y);
      uniforms.uMovement.value = cfg.movement;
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
      uniforms.uSheen.value = cfg.sheen * fx;
      uniforms.uGlow.value = cfg.glow * fx;
      uniforms.uFog.value = cfg.fog * fx;
      uniforms.uRain.value = cfg.rain * fx;
      uniforms.uSurf.value = cfg.surf * fx;
      uniforms.uSparkle.value = cfg.sparkle * fx;
      uniforms.uLeaves.value = cfg.leaves * fx;
      uniforms.uFireflies.value = cfg.fireflies * fx;
      uniforms.uStars.value = cfg.stars * fx;
      uniforms.uStress.value = stressRef.current ? 1 : 0;

      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      geometry.dispose();
      material?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [motion]);

  // ---- Textures: reload when the wallpaper changes ----
  useEffect(() => {
    let cancelled = false;
    const loader = new THREE.TextureLoader();

    Promise.all([loader.loadAsync(imageUrl), loader.loadAsync(depthUrl)])
      .then(([image, depth]) => {
        if (cancelled) {
          image.dispose();
          depth.dispose();
          return;
        }
        // Colour values go straight through, untouched: same as a plain GLES texture on Android.
        image.colorSpace = THREE.NoColorSpace;
        image.minFilter = THREE.LinearMipmapLinearFilter;
        depth.colorSpace = THREE.NoColorSpace;
        depth.minFilter = THREE.LinearFilter;
        depth.generateMipmaps = false;

        const old = texturesRef.current;
        const blur = makeBlurTexture(image.image as HTMLImageElement);
        texturesRef.current = { image, depth, blur, aspect: imageAspect };
        shownAtRef.current = performance.now(); // play the unlock zoom for each new wallpaper
        old?.image.dispose();
        old?.blur.dispose();
        old?.depth.dispose();
        setLoaded({ url: imageUrl });
      })
      .catch((e) => {
        console.error("DepthViewer: could not load", imageUrl, e);
        if (!cancelled) setLoaded({ url: imageUrl, error: "Could not load this wallpaper." });
      });

    return () => {
      cancelled = true;
    };
  }, [imageUrl, depthUrl, imageAspect]);

  // Free the last textures on unmount.
  useEffect(
    () => () => {
      texturesRef.current?.image.dispose();
      texturesRef.current?.blur.dispose();
      texturesRef.current?.depth.dispose();
      texturesRef.current = null;
    },
    [],
  );

  return (
    <div className={`overflow-hidden bg-black ${className ?? "relative"}`}>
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

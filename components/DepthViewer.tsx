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
  /** Position + size of the viewer, e.g. "absolute inset-0". Default: "relative". */
  className?: string;
};

type Textures = { image: THREE.Texture; depth: THREE.Texture; aspect: number };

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
  const texturesRef = useRef<Textures | null>(null);
  /** When the wallpaper last appeared (performance.now()), for the unlock-zoom animation. */
  const shownAtRef = useRef(0);
  useEffect(() => {
    if (replayToken) shownAtRef.current = performance.now();
  }, [replayToken]);
  useEffect(() => {
    configRef.current = config;
    showDepthRef.current = showDepth;
  }, [config, showDepth]);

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
      uOffset: { value: new THREE.Vector2() },
      uMovement: { value: 0 },
      uZoom: { value: 1 },
      uCover: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uSheen: { value: 0 },
      uGlow: { value: 0 },
      uFog: { value: 0 },
      uRain: { value: 0 },
      uSurf: { value: 0 },
      uSparkle: { value: 0 },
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

      const cfg = configRef.current;
      const offset = motion.update(dt, now, cfg);
      const tex = texturesRef.current;
      if (!material || !tex) return;

      const { width, height } = renderer.domElement;
      const screenAspect = width / height;
      if (screenAspect > tex.aspect) uniforms.uCover.value.set(1, tex.aspect / screenAspect);
      else uniforms.uCover.value.set(screenAspect / tex.aspect, 1);

      uniforms.uImage.value = showDepthRef.current ? tex.depth : tex.image;
      uniforms.uDepth.value = tex.depth;
      uniforms.uOffset.value.set(offset.x, offset.y);
      uniforms.uMovement.value = cfg.movement;
      uniforms.uZoom.value = cfg.zoom * unlockZoomFactor(cfg.unlockZoom, now - shownAtRef.current);
      uniforms.uTime.value = shaderTime(now);
      // Effects are off in depth view, so the raw depth map is visible.
      const fx = showDepthRef.current ? 0 : 1;
      uniforms.uSheen.value = cfg.sheen * fx;
      uniforms.uGlow.value = cfg.glow * fx;
      uniforms.uFog.value = cfg.fog * fx;
      uniforms.uRain.value = cfg.rain * fx;
      uniforms.uSurf.value = cfg.surf * fx;
      uniforms.uSparkle.value = cfg.sparkle * fx;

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
        texturesRef.current = { image, depth, aspect: imageAspect };
        shownAtRef.current = performance.now(); // play the unlock zoom for each new wallpaper
        old?.image.dispose();
        old?.depth.dispose();
        setLoaded({ url: imageUrl });
      })
      .catch(() => {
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

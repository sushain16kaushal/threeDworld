"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MotionController } from "@/lib/motion";

export type MotionSource = "pointer" | "gyro" | "needs-permission" | "no-https";

/** iOS Safari: motion sensors need an explicit permission request from a tap. */
type WithPermission<T> = T & { requestPermission?: () => Promise<"granted" | "denied"> };
const needsPermission = () =>
  typeof (DeviceMotionEvent as WithPermission<typeof DeviceMotionEvent>).requestPermission === "function" ||
  typeof (DeviceOrientationEvent as WithPermission<typeof DeviceOrientationEvent>).requestPermission === "function";

/**
 * Feeds a MotionController from the gyroscope (phones) or the mouse position across the
 * window (desktop). `touchHandlers` go on the wallpaper element: dragging it is the fallback
 * on phones without a gyroscope. `requestPermission` must be called from a tap (iOS).
 */
export function useMotionInput(motion: MotionController) {
  const [source, setSource] = useState<MotionSource>("pointer");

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
    // rotationRate's names don't follow its old spec text (alpha = Z, beta = X, gamma = Y).
    // Chrome on Android and Safari on iOS send alpha = X axis (tilting up/down),
    // beta = Y axis (tilting left/right), gamma = Z axis (turning like a steering wheel).
    // Reading beta/gamma made left/right tilt move the wallpaper up/down.
    let lastStamp: number | null = null;
    window.addEventListener("devicemotion", (e) => {
      const rate = e.rotationRate;
      if (rate?.alpha == null || rate.beta == null) return; // no gyroscope, or a desktop's empty event
      const dt = lastStamp === null ? 1 / 60 : Math.min(Math.max((e.timeStamp - lastStamp) / 1000, 0), 0.1);
      lastStamp = e.timeStamp;
      motion.setRotationRate(rate.alpha, rate.beta, dt, performance.now());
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

  const requestPermission = useCallback(async () => {
    try {
      // Both prompts must come from this tap. The listeners are already attached and
      // start receiving data once granted.
      const motionResult = await (DeviceMotionEvent as WithPermission<typeof DeviceMotionEvent>).requestPermission?.();
      const orientResult = await (DeviceOrientationEvent as WithPermission<typeof DeviceOrientationEvent>).requestPermission?.();
      if (motionResult !== "granted" && orientResult !== "granted") setSource("pointer");
    } catch {
      setSource("pointer");
    }
  }, []);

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
  const touchHandlers = {
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "mouse" || motion.hasGyro) return;
      const r = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      motion.setPointer(x, y, performance.now());
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType !== "mouse") motion.releasePointer();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType !== "mouse") motion.releasePointer();
    },
  };

  return { source, requestPermission, touchHandlers };
}

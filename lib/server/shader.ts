import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { INTERACTIVE } from "@/lib/interact";
import { DEFAULT_CONFIG, type WallpaperConfig } from "@/lib/motion";
import { SITE_URL } from "@/lib/seo";
import { hash } from "@/lib/server/app-api";

/**
 * What the Android app needs to run the current parallax.frag without a new APK (GET /api/shader).
 * A new effect that is only shader code needs its key in DEFAULT_CONFIG and an entry below:
 * An effect that reacts to touch needs no new APK either if it uses a touch channel (INTERACTIVE in lib/interact.ts).
 * tests/shader-api.test.ts fails until every uniform is accounted for.
 */

type ConfigKey = keyof WallpaperConfig;

/**
 * Lowest Android versionCode whose Kotlin side sets everything this shader reads. Raise it when the
 * shader starts to need something new from the app: a texture, another kind of touch (not for a plain effect,
 * nor for one on a touch channel). 13: the first app with uTouch, uTouchVel and "interactive".
 */
export const SHADER_MIN_APP_VERSION_CODE = 13;

/** The app keeps drawing while one of these is above 0. */
export const ANIMATED_KEYS = [
  "glow", "fog", "rain", "surf", "sparkle", "leaves", "fireflies", "stars", "ripple", "dust", "drift",
  "spin", "fall", "flicker", "traffic", "glass", "wind", "petals", "snow", "fireworks", "clock", "mist",
  "hover", "haze", "smoke", "skyLanterns", "accretion", "cockpit", "nightLights", "crystalBreath", "ringFlow",
] satisfies ConfigKey[];

/** Config keys the app converts (top-left to bottom-left origin) before setting uFoo. Other keys: foo goes to uFoo as is. */
export const UNIFORMS = {
  /** [x0, y0, x1, y1] to vec4(x0, 1 - y1, x1, 1 - y0) */
  areaBounds: ["fallArea", "glassArea", "windArea", "frostArea", "mistArea", "powerArea", "puddleArea", "steamArea", "hazeArea", "lakeArea"],
  /** [x0, y0, x1, y1] to vec4(centre x, 1 - centre y, half width, half height) */
  areaCenter: ["spinArea", "clockArea", "lanternArea", "carArea", "holeArea", "globeArea", "radarArea", "planetBig", "planetMid", "planetSmall"],
  /** [x, y] to vec2(x, 1 - y) */
  points: ["flareAt", "smokeAt", "heartAt", "treeAt", "curlAt", "crestAt", "homeAt", "stormAt", "crystalAt", "visorAt"],
  /** Degrees clockwise on screen to radians: -angle * PI / 180 */
  anglesDeg: ["spinAngle"],
} satisfies Record<string, ConfigKey[]>;

/** Numeric defaults. The app takes 0 for a key that isn't listed, so only the others are. */
const defaults = Object.fromEntries(Object.entries(DEFAULT_CONFIG).filter(([, v]) => typeof v === "number" && v !== 0));

async function buildPayload() {
  // The file the site serves at shaderUrl. next.config.ts adds it to the server functions' files.
  const source = await readFile(path.join(process.cwd(), "public", "shaders", "parallax.frag"));
  const payload = {
    shaderUrl: `${SITE_URL}/shaders/parallax.frag`,
    sha256: createHash("sha256").update(source).digest("hex"),
    minAppVersionCode: SHADER_MIN_APP_VERSION_CODE,
    defaults,
    animatedKeys: ANIMATED_KEYS,
    uniforms: UNIFORMS,
    interactive: INTERACTIVE,
  };
  return { version: hash(JSON.stringify(payload)), ...payload };
}

let cached: ReturnType<typeof buildPayload> | undefined;

/** `version` changes with the shader file or anything else here. Throws if the file can't be read. */
export function shaderPayload() {
  // A deployment's file never changes; in development it does.
  if (process.env.NODE_ENV !== "production") return buildPayload();
  cached ??= buildPayload().catch((e) => {
    cached = undefined;
    throw e;
  });
  return cached;
}

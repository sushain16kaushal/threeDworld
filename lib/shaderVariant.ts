/**
 * parallax.frag holds every effect, but a wallpaper uses a few. Compiling them all takes a desktop browser on
 * Windows many seconds (Direct3D's compiler). So the website compiles a wallpaper's own version: the effects its
 * config has at 0 become constants, and the compiler drops their code. The picture is the same.
 *
 * Turning an effect on (a slider in the editor) needs a new one. Like lib/motion.ts, no web dependencies.
 */

import type { WallpaperConfig } from "@/lib/motion";

/** Uniforms the viewer sets from touches, and the config key that has to be above 0 for them to be used. */
const NATIVE: [name: string, type: string, keys: (keyof WallpaperConfig)[]][] = [
  ["uDrone", "vec4", ["drone"]],
  ["uPower", "vec2", ["overcharge"]],
  ["uLantern", "vec2", ["lantern"]],
  ["uTimeOfDay", "float", ["dayNight"]],
];

/** Config keys that are effect strengths: at 0 the shader does nothing with them. */
const isOff = (c: WallpaperConfig, key: string) => {
  const v = (c as unknown as Record<string, unknown>)[key];
  // The midnight show turns uFireworks on by itself.
  return v === 0 && !(key === "fireworks" && c.midnight > 0);
};

/** `source` for this config only. GLSL ES 3 (arrays as constants), which three.js compiles to. */
export function shaderFor(source: string, config: WallpaperConfig) {
  let out = source.replace(/^uniform float u(\w+);/gm, (line, name: string) => {
    return isOff(config, name[0].toLowerCase() + name.slice(1)) ? `const float u${name} = 0.0;` : line;
  });
  for (const [name, type, keys] of NATIVE) {
    if (keys.every((k) => config[k] === 0)) out = out.replace(`uniform ${type} ${name};`, `const ${type} ${name} = ${type}(0.0);`);
  }
  if (config.puddles === 0) {
    out = out.replace("uniform vec4 uRings[6];", `const vec4 uRings[6] = vec4[6](${Array(6).fill("vec4(0.0)").join(", ")});`);
  }
  return out;
}

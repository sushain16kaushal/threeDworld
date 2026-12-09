// Depth parallax fragment shader. GLSL ES 1.00: works as-is in WebGL and OpenGL ES 2.0/3.0.
//
// The web preview (three.js) and the Android live wallpaper both run this file.
// Keep the two in sync so the wallpaper looks the same in both.
//
// Inputs:
//   uImage      the wallpaper (image.webp)
//   uDepth      its depth map (depth.png): white = near, black = far
//   uOffset     smoothed tilt, each axis in -1..1 (0,0 = phone/mouse at rest).
//               +x = viewer moves right, +y = viewer moves up. config "vertical" is already applied.
//   uMovement   config.json "movement": how far the nearest/farthest pixels shift, in UV units
//   uZoom       config.json "zoom" (times the unlock-zoom animation, done on the CPU)
//   uCover      aspect fix so the image covers the screen without stretching (see below)
//   uTime       seconds, wrapped (e.g. time % 1000.0) to keep float precision
//   uSheen      config.json "sheen":     light sweep on near objects that follows the tilt, 0 = off
//   uGlow       config.json "glow":      neon lights pulse, 0 = off
//   uFog        config.json "fog":       drifting haze in the far distance, 0 = off
//   uRain       config.json "rain":      rain streaks, hidden behind near objects, 0 = off
//   uSurf       config.json "surf":      bands of light rolling in over glowing water, far to near, 0 = off
//   uSparkle    config.json "sparkle":   twinkling glints drifting on glowing water, 0 = off
//
// uCover, computed on the CPU once per resize:
//   screenAspect = width / height, imageAspect = imageWidth / imageHeight
//   screen wider than image:  uCover = vec2(1.0, imageAspect / screenAspect)
//   otherwise:                uCover = vec2(screenAspect / imageAspect, 1.0)

// highp where available: with mediump, UVs on a ~1700px texture can snap to 1-2px steps on some phones.
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uImage;
uniform sampler2D uDepth;
uniform vec2 uOffset;
uniform float uMovement;
uniform float uZoom;
uniform vec2 uCover;
uniform float uTime;
uniform float uSheen;
uniform float uGlow;
uniform float uFog;
uniform float uRain;
uniform float uSurf;
uniform float uSparkle;

varying vec2 vUv; // 0..1 across the screen, (0,0) = bottom-left

// Depth that stays still. 0.5 = mid-depth: near pixels move one way, far pixels the other,
// so the largest shift at either end is only half of uMovement.
const float FOCUS = 0.5;

// Depth layers checked per pixel. More = cleaner edges, fewer = faster. 8 is fine on low-end phones.
const int STEPS = 12;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

// Smooth 2D value noise, used for the fog.
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

// One layer of rain: thin slanted streaks falling down.
float streaks(vec2 p, float columns, float speed, float seed) {
  p.x += p.y * 0.15; // wind slant
  float column = floor(p.x * columns);
  float r = hash(vec2(column, seed));
  float x = fract(p.x * columns);
  float y = fract(p.y * 1.2 + uTime * speed * (0.8 + 0.4 * r) + r * 7.0);
  float line = 1.0 - smoothstep(0.0, 0.12, abs(x - 0.5)); // thin vertical line
  float drop = smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.08, 0.3, y)); // short streak
  return step(r, 0.45) * line * drop;
}

void main() {
  // Cover the screen and zoom in around the centre.
  vec2 base = (vUv - 0.5) * uCover / uZoom + 0.5;
  vec2 k = uOffset * uMovement; // shift per unit of (depth - FOCUS)

  // ---- Parallax by ray-marching the depth map ----
  // For this screen pixel, a surface at depth h would show the image at base + k*(h - FOCUS).
  // Walk h from nearest (1) to farthest (0) and stop at the first layer where the depth map
  // is at least that near: the frontmost surface wins, so near objects hide what's behind
  // them instead of showing their edges twice.
  float prevH = 1.0;
  float prevGap = texture2D(uDepth, base + k * (1.0 - FOCUS)).r - 1.0; // <= 0
  float h = 0.0;
  for (int i = 1; i <= STEPS; i++) {
    float layer = 1.0 - float(i) / float(STEPS);
    float gap = texture2D(uDepth, base + k * (layer - FOCUS)).r - layer;
    if (gap >= 0.0) {
      // Crossed the surface between prevH and layer: interpolate for a smooth result.
      h = mix(prevH, layer, prevGap / min(prevGap - gap, -0.0001));
      break;
    }
    prevH = layer;
    prevGap = gap;
  }
  vec2 uv = base + k * (h - FOCUS);

  float depth = texture2D(uDepth, uv).r;
  vec3 color = texture2D(uImage, uv).rgb;
  float luma = dot(color, vec3(0.299, 0.587, 0.114));

  // ---- Glowing water: blue/cyan pixels that aren't sky (sky has depth ~0) ----
  float water = smoothstep(0.1, 0.35, color.b - color.r)
              * smoothstep(0.2, 0.5, max(color.g, color.b))
              * smoothstep(0.03, 0.12, depth);

  // Surf: bright bands travelling along the depth map from far to near, like waves rolling in.
  float surfPhase = depth * 6.0 - uTime * 0.25;
  float surfBand = pow(0.5 + 0.5 * sin(surfPhase * 6.2832), 6.0);
  color += (color * 1.2 + vec3(0.05, 0.25, 0.35)) * surfBand * water * uSurf; // brighten + a cyan glow

  // Sparkle: a few cells of a fine grid twinkle, drifting slowly towards the viewer.
  vec2 glint = vec2(uv.x, uv.y * 16.0 / 9.0) * 80.0 + vec2(0.0, uTime * 1.5);
  float glintSeed = hash(floor(glint) + 31.0);
  float twinkle = pow(max(0.0, sin(uTime * (2.0 + 3.0 * glintSeed) + glintSeed * 40.0)), 20.0);
  float glintDot = 1.0 - smoothstep(0.0, 0.35, length(fract(glint) - 0.5));
  color += vec3(0.7, 0.95, 1.0) * step(0.85, glintSeed) * twinkle * glintDot * water * uSparkle * 1.8;

  // ---- Neon glow: bright, saturated pixels (neon signs, lights) slowly pulse ----
  float peak = max(max(color.r, color.g), color.b);
  float saturation = peak - min(min(color.r, color.g), color.b);
  float neon = smoothstep(0.55, 0.9, peak) * smoothstep(0.25, 0.6, saturation);
  float pulse = 0.5 + 0.5 * sin(uTime * 2.0 + depth * 8.0); // phase by depth: lights don't pulse in sync
  color += color * neon * pulse * uGlow * 0.6;

  // ---- Fog: haze drifting sideways, only in the far distance ----
  float far = 1.0 - smoothstep(0.15, 0.55, depth);
  vec2 fogUv = vec2(uv.x * 3.0 + uTime * 0.04, uv.y * 5.0);
  float haze = noise(fogUv) * 0.6 + noise(fogUv * 2.3 - uTime * 0.03) * 0.4;
  vec3 fogColor = color * 0.6 + 0.3; // a lighter tint of the scene's own colours
  color = mix(color, fogColor, far * haze * uFog * 0.8);

  // ---- Rain: two layers at mid depths, hidden where the scene is nearer than the layer ----
  vec2 rainFar = base + k * (0.35 - FOCUS);
  vec2 rainNear = base + k * (0.6 - FOCUS);
  float rain = streaks(rainFar, 70.0, 1.6, 1.0) * 0.6 * (1.0 - smoothstep(0.3, 0.4, depth))
             + streaks(rainNear, 40.0, 2.2, 2.0) * (1.0 - smoothstep(0.55, 0.65, depth));
  color += vec3(0.75, 0.85, 1.0) * rain * uRain * 0.45;

  // ---- Sheen: a diagonal band of light across near objects that slides with the tilt ----
  float near = smoothstep(0.45, 0.85, depth);
  float diagonal = dot(vUv - 0.5, vec2(0.86, 0.5));
  float band = exp(-pow((diagonal - uOffset.x * 0.6 - uOffset.y * 0.3) * 6.0, 2.0));
  color += vec3(0.8, 0.9, 1.0) * band * near * (0.3 + luma) * uSheen * 0.35;

  gl_FragColor = vec4(color, 1.0);
}

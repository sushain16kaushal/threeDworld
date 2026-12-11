# Android handoff package

> **Read this first.** This file comes from the web repo as part of a zip package
> (commit `b199f8a`, 2026-12-11). The web repo is the source of truth; you don't have it, so in this package:
>
> - Paths below are web repo paths. Here: `public/shaders/parallax.frag` → `assets/shaders/parallax.frag`,
>   `public/packs/…` → `assets/packs/…`, `lib/…` and `components/…` → `reference/lib/…`, `reference/components/…`.
> - **Compare with `reference/frames/<id>/`**, not the `/preview` links below (the web preview
>   isn't part of this package). They are the web preview's own renders of each pack with its
>   `config.json`, at **1080 × 2400** (a 20:9 phone), unlock zoom finished:
>   - `rest.webp`: no tilt, `uOffset = (0, 0)`.
>   - `left.webp` / `right.webp`: full tilt, `uOffset = (-1, vertical)` / `(1, vertical)`
>     (`vertical` from the pack's config.json).
>   - These three have the animated effects off (`uGlow`, `uFog`, `uRain`, `uSurf`, `uSparkle` = 0;
>     `uSheen` stays on), so they don't depend on time. Render the same on Android and they should
>     match closely: same crop, orientation, colours, and the same near/far shift at the edges.
>   - `effects.webp`: no tilt, effects on, to show the intended look. These animate, so compare
>     the look, not the pixels.
> - Section 2's sync options (submodule, download) don't apply: a newer zip replaces this
>   package's files as a whole. Report mismatches to the web side instead of changing the shader.

---

# Android handoff: depth live wallpaper

This file is for the Android developer and their coding assistant. Put it in the Android repo as
`CLAUDE.md` (or link it from there). It describes everything the app has to match. The web repo
is the source of truth: when this file and the web code disagree, the web code wins.

**Goal:** the live wallpaper looks and moves exactly like the web preview (`/preview`) for the
same pack, `config.json` and screen shape.

---

## 1. Rules

1. **Never edit `parallax.frag`.** Use it byte for byte. If something looks wrong, the bug is in
   the Kotlin side (uniforms, textures, motion). If the shader really needs a change, it's made in
   the web repo first and copied over.
2. **Port the maths, don't redesign it.** Constants, formulas and their order are below. Use the
   same values even where a different one seems nicer. Tuning happens in `config.json`.
3. **Missing config keys fall back to the defaults** (section 3). Older packs don't have every key.
4. **When something doesn't match the web preview, report it** (what, which pack, which device)
   instead of working around it on one side only.

## 2. Files to take from the web repo

| Web repo path | Android use |
|---|---|
| `public/shaders/parallax.frag` | Fragment shader, as-is (e.g. `assets/shaders/parallax.frag`) |
| `public/packs/<id>/image.webp` | Wallpaper image |
| `public/packs/<id>/depth.png` | Depth map, same size as the image. White = near, black = far |
| `public/packs/<id>/config.json` | Settings for that wallpaper |
| `public/packs/index.json` | List of packs: `id`, `title`, `width`, `height` |
| `lib/motion.ts` | Reference for the motion port (section 5) |
| `lib/crop.ts` | Reference for the framing maths (section 6) |
| `components/DepthViewer.tsx` | Reference for how the web sets uniforms and textures |

`thumb.webp` is only for the web UI.

**Keep them in sync automatically.** Copying by hand makes the two apps drift apart. Either:
- add the web repo as a git submodule and have a Gradle task copy the shader and packs into
  `assets/` before each build, or
- download packs at runtime from the deployed site (`/packs/index.json`, then each pack's files).

Load from `assets/` or files, **not** `res/drawable`: drawables are rescaled for screen density.

## 3. config.json

```json
{
  "movement": 0.07, "zoom": 1.09, "smoothing": 0.1, "autoSway": true,
  "vertical": 0.2, "sensitivity": 1.5, "sheen": 0.5, "glow": 0.4, "fog": 0.4,
  "rain": 0, "surf": 0, "sparkle": 0, "unlockZoom": 0.1,
  "focusX": 0.5, "focusY": 0.5,
  "fit": "smart", "subject": [0, 0, 1, 1]
}
```

These are the defaults. Merge the file over them.

| Key | Meaning |
|---|---|
| `movement` | Parallax shift at full tilt, in image UV units. Goes to `uMovement` |
| `zoom` | Scale-up so shifted edges stay off-screen. Goes to `uZoom` |
| `smoothing` | Easing per 60 fps frame, 0–1 (section 5) |
| `autoSway` | Slow automatic motion after 2 s without input |
| `vertical` | Share of the motion used for up/down tilt. Multiplies the y offset before the shader |
| `sensitivity` | Full effect at `8 / sensitivity` degrees of rotation (section 5) |
| `sheen`, `glow`, `fog`, `rain`, `surf`, `sparkle` | Effect strengths 0–1, straight to `uSheen` … `uSparkle`. 0 = off |
| `unlockZoom` | Extra zoom at appearance, eases out over 0.9 s. Goes to `uUnlock` |
| `focusX`, `focusY` | Framing: image point (0–1, 0 = left / top) the crop centres on. Goes to `uFocus` (section 6) |
| `fit` | `"smart"`: never cut the subject off (section 6). `"cover"`: always fill the screen. Goes to `uFit` (1 / 0) |
| `subject` | `[x0, y0, x1, y1]`, 0–1 from the top-left: what smart fit keeps on screen. Goes to `uSubject` |

## 4. Rendering

**Vertex shader:** a full-screen quad, two triangles, `aPosition` in −1..1:

```glsl
attribute vec2 aPosition;
varying vec2 vUv;
void main() { vUv = aPosition * 0.5 + 0.5; gl_Position = vec4(aPosition, 0.0, 1.0); }
```

`vUv` = (0,0) at the bottom-left of the screen. Don't flip it here (see Textures).

**Textures**
- Decode with `BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.ARGB_8888; inScaled = false }`.
  Do this for `depth.png` too, so a grey PNG isn't decoded as `ALPHA_8`.
- **Flip each bitmap vertically before upload** (`Matrix().apply { preScale(1f, -1f) }`), so texture
  v = 0 is the bottom of the image. The web does the same. Don't flip `vUv` in the vertex shader
  instead: then `uFocus` and the light sweep would be mirrored.
- Upload with `GLUtils.texImage2D`, then `recycle()` the bitmaps.
- `GL_CLAMP_TO_EDGE` on S and T. `GL_LINEAR` mag filter.
- The images are **not power-of-two** (e.g. 941×1672). On **OpenGL ES 2.0**: min filter
  `GL_LINEAR`, no mipmaps, no `GL_REPEAT`, or the texture is incomplete and draws black.
  On **ES 3.0** the image may use `GL_LINEAR_MIPMAP_LINEAR` with `glGenerateMipmap` (the web does).
  The depth map always uses `GL_LINEAR`, no mipmaps.
- No sRGB conversion: upload the bytes as they are.
- **Third texture, `uBlur`** (for the smart-fit fill): from the flipped image bitmap, halve it with
  `Bitmap.createScaledBitmap(b, max(1, w / 2), max(1, h / 2), true)` again and again until it's at most
  32 px wide. Upload with `GL_LINEAR`, `GL_CLAMP_TO_EDGE`, no mipmaps. The web does exactly this.

**Uniforms, every frame**

| Uniform | Value |
|---|---|
| `uImage`, `uDepth`, `uBlur` | texture units 0, 1 and 2 |
| `uOffset` | smoothed offset from section 5 (`vertical` already applied) |
| `uMovement` | `movement` |
| `uZoom` | `zoom` |
| `uUnlock` | `1 + unlockZoom * (1 - t)^3`, `t = clamp(msSinceShown / 900, 0, 1)` |
| `uCover` | see below, from the surface size and the image size |
| `uFocus` | `(focusX, 1 - focusY)` |
| `uFit` | `1.0` if `fit == "smart"`, else `0.0` |
| `uSubject` | `(x0, 1 - y1, x1, 1 - y0)` from `subject` |
| `uTime` | `(SystemClock.elapsedRealtime() / 1000.0) % 1000.0` |
| `uSheen` … `uSparkle` | the config values |
| `uStress` | always `0.0` (a preview-only debug view) |

```kotlin
val screenAspect = surfaceWidth.toFloat() / surfaceHeight
val imageAspect = imageWidth.toFloat() / imageHeight
val cover = if (screenAspect > imageAspect) floatArrayOf(1f, imageAspect / screenAspect)
            else floatArrayOf(screenAspect / imageAspect, 1f)
```

Recompute `uCover` and call `glViewport` in `onSurfaceChanged`.

## 5. Motion (port of `lib/motion.ts`)

Constants:

| Name | Value |
|---|---|
| `TILT_RANGE_DEG` | 8 (degrees of rotation for full offset at sensitivity 1) |
| `SWAY_X`, `SWAY_Y` | 0.85, 0.35 |
| `RECENTER_SECONDS` | 5 |
| `GYRO_DEADZONE_DEG_S` | 1 |
| `GYRO_ACTIVE_DEG_S` | 4 |
| `IDLE_MS` | 2000 |
| `SWAY_FADE_MS` | 1500 |
| `UNLOCK_ZOOM_MS` | 900 |

State: `rot = (0,0)` degrees, `input = (0,0)`, `offset = (0,0)`, `lastActive = (0,0)`,
`lastInputAt = -infinity` (ms), `time = 0` (s).

**Gyroscope** (`Sensor.TYPE_GYROSCOPE`, rad/s, convert to deg/s; `SENSOR_DELAY_GAME`). On each event,
with `dt` = seconds since the previous event, capped at 0.1:

```
dz(v) = if |v| < 1 then 0 else v
rateX = sensor x (deg/s)   // up/down tilt   (web: beta)
rateY = sensor y (deg/s)   // left/right tilt (web: gamma)
range = 8 / clamp(sensitivity, 0.5, 3)
rot.x = clamp(rot.x + dz(rateY) * dt, -range, range)
rot.y = clamp(rot.y + dz(rateX) * dt, -range, range)
if hypot(rateX, rateY) > 4: lastInputAt = now
```

**Every frame** (`dt` = seconds since the last frame, capped at 0.1; `now` in ms):

```
time += dt

// Re-centre: the wallpaper drifts back when the phone is held still.
decay = exp(-dt / 5)
rot *= decay
input = rot / range

target = input
if autoSway:
    w = clamp((now - lastInputAt - 2000) / 1500, 0, 1)
    sway = (sin(time * 0.55) * 0.85, sin(time * 0.37 + 1.3) * 0.35)
    target = input * (1 - w) + sway * w

target.y *= clamp(vertical, 0, 1)

s = clamp(smoothing, 0.001, 1)
a = 1 - (1 - s)^(dt * 60)          // frame-rate independent
offset += (target - offset) * a     // -> uOffset
```

**No gyroscope** (fallback): use absolute tilt angles (`TYPE_ROTATION_VECTOR`, or accelerometer +
magnetometer) as `beta` (front/back) and `gamma` (left/right), in degrees:

```
first reading: rest = (beta, gamma)
every frame:   k = 1 - exp(-dt / 5)
               rest += ((beta, gamma) - rest) * k
               x = clamp((gamma - rest.gamma) / range, -1, 1)
               y = clamp((beta  - rest.beta)  / range, -1, 1)
               input = (x, y)
               if distance((x, y), lastActive) > 0.03: lastActive = (x, y); lastInputAt = now
```

…then continue from `target = input` as above.

**Sign:** +x = viewer moved right. Far pixels move with the viewer, near pixels against. If it feels
backwards on a device, report it so the web is fixed the same way. Don't flip only on Android.

**Orientation:** the axes assume portrait. If the launcher rotates to landscape, swap the gyro axes
by `Display.getRotation()`.

## 6. Framing (why the sides get cut)

Most phones are about 20:9 (e.g. 1080×2400), but the images are 9:16. To fill the screen without
stretching, the image is scaled to cover it, so the sides are cut off. With `zoom 1.09`, a
20:9 phone shows about **73% of the image's width and 92% of its height**. A foldable's inner
screen shows only about **60% of the height**. This is expected, not a bug.

`focusX` / `focusY` slide the visible window towards the subject. The shader keeps it far enough
from the edges that the tilt never runs off the image, so a focus near the edge stops early.

**Smart fit** (`fit: "smart"`, the default) guarantees that the `subject` box is never cut off, on any
screen, even at full tilt. If it doesn't fit, the view zooms out just enough and the screen past the
image edges shows a blurred, darkened mirror of the image (from `uBlur`). If it fits, the result is
identical to cover. All of this happens in the shader: pass `uFit`, `uSubject` and `uBlur`, nothing else.

To compare a screen shape directly, open `/preview?pack=<id>&screen=<9x16|9x19.5|9x20|9x21|fold|tablet>`
(add `&safe=1` for the safe zone, `&lock=1` for the lock screen overlay, `&tilt=left` or `&tilt=right`
to hold full tilt, `&stress=1` to tint stretched pixels red).

To check a device: open `/preview` on a desktop, pick the same shape under **Framing → Screen**,
and compare. The crop map shows exactly what's visible. `lib/crop.ts` has the same maths on the
CPU if you need it (e.g. for a picker thumbnail that shows the real crop).

## 7. Live wallpaper service

- A `WallpaperService` whose `Engine` runs an EGL context (ES 2.0, or 3.0 if available) on the
  engine's `SurfaceHolder`. `GLSurfaceView` doesn't attach to a wallpaper surface by itself: use
  the usual subclass whose `getHolder()` returns the engine's holder, or manage EGL yourself.
- **`onVisibilityChanged(true)`:** register the sensor, start rendering, set `shownAt = now` (plays
  the unlock zoom). Also reset `lastFrameTime`, so the first `dt` isn't huge.
- **`onVisibilityChanged(false)`:** unregister the sensor and stop rendering. This saves the most battery.
- **`onOffsetsChanged`:** ignore it. Home-screen page scrolling must not move the wallpaper.
- **`onSurfaceChanged`:** viewport + `uCover`.
- Loading a new pack: read `config.json`, merge over the defaults, upload both textures, set `shownAt = now`.
- The system wallpaper picker's preview (`isPreview()`) should behave the same.

## 8. Performance and battery

- **Frame rate:** 30 fps is enough. Render continuously while any of `glow`, `fog`, `rain`, `surf`
  or `sparkle` is above 0, or while `autoSway` is on (it never stops moving). Otherwise, stop
  drawing once `|target − offset|` is below ~0.0005 and redraw when the sensor moves it again.
- **Slow phones:** the shader does a 12-step ray-march per pixel. If a low-end phone drops frames,
  first render at a lower resolution with `holder.setFixedSize(w * 3 / 4, h * 3 / 4)` (the system
  scales it up). Lowering `STEPS` to 8 in the shader also works, but agree it with the web side
  first (rule 1).
- Use `highp` where available. The shader already picks it. With `mediump`, the image can look
  slightly stair-stepped on some GPUs.

## 9. Done when

On at least three phones (a budget one, a flagship, and a 20:9 or taller one):

- [ ] Every pack looks the same as `/preview` with the same screen shape. Check orientation, colours
      and that near objects hide what's behind them.
- [ ] *Show depth map* on the web and a debug toggle on Android (`uImage = depth`) show the same picture.
- [ ] Tilting left/right moves near and far layers the way the web does with the mouse.
- [ ] Full effect at about 5° of tilt (sensitivity 1.5), not 8°.
- [ ] At full tilt, edges of near objects look like `/preview?pack=<id>&tilt=right` (no extra smears).
- [ ] Holding still: the wallpaper drifts back to centre within a few seconds, then auto-sway starts.
- [ ] Unlock: the zoom-out plays on every unlock.
- [ ] Home-screen page swipes don't move the wallpaper.
- [ ] No black textures on an ES 2.0 device.
- [ ] Smart fit: `/preview?pack=cybercity-hovercar&screen=9x21` (a pack that zooms out) shows the
      whole car with soft blurred bands, and so does a 21:9 phone.
- [ ] Smooth at 30 fps on the budget phone, and no rendering while the wallpaper is hidden.

## 10. Not done yet (web side)

- **Reference frames:** PNG renders of each pack at fixed screen sizes and tilt values, for
  pixel comparison in an Android test. Until then, compare by eye with `/preview`.
- **`version` key in `config.json`:** not added yet. Treat unknown keys as "ignore", missing keys as "default".

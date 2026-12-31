# Depth Wallpapers

3D depth ("fluid") wallpapers that move as you tilt your phone. This repo has:

- **Depth map generator**: `scripts/depth/`. Turns each image in `/images` into a wallpaper pack.
- **Web preview**: `/preview`. A three.js page that shows the parallax effect with mouse, gyroscope or auto-sway, plus sliders to tune and export `config.json`.
- **The shared shader**: `public/shaders/parallax.frag`. The same GLSL file runs on the web and in the Android live wallpaper.

- **Website + admin dashboard** (Auradepth): `/` and `/admin`, with Supabase and ImageKit. See [WEBSITE.md](WEBSITE.md).

## Quick start

Requires Node 22.18 or newer (the scripts import the TypeScript files in `lib/` directly).

```bash
npm install
npm run depth        # images/*.png  ->  public/packs/<name>/
npm run bg           # background layer for each pack (so tilting can go further)
npm run strands      # after depth or bg remade anime-sakura: joins its thin strands of hair again
npm run check:safe   # does every pack keep its subject on screen on every phone?
npm run dev          # open http://localhost:3000/preview
```

## 1. Depth maps

Put the wallpapers in `/images` as PNG, JPG or WebP. New images should be **1024 × 2048 (1:2) with the subject inside the safe zone**, so no phone cuts it off: see [IMAGE_SPEC.md](IMAGE_SPEC.md). (The current packs are 9:16.) Then run:

```bash
npm run depth                       # every image
npm run depth -- --only street      # only images whose name contains "street"
npm run depth -- --dilate 5         # grow near objects' edges by 5 px (default 3, 0 = off)
npm run depth -- --blur 2           # smooth the depth map afterwards (default 1, 0 = off)
npm run depth -- --reset-config     # also overwrite config.json with the defaults
```

The first run downloads the model, about 100 MB, to `.cache/models` (git-ignored). After that it takes about 10 s per image on a laptop CPU. No GPU or Python is needed.

Each image becomes a pack in `public/packs/<name>/`, and the folder name comes from the file name (`Neon City.png` becomes `neon-city`):

| File          | What it is                                                                         |
| ------------- | ---------------------------------------------------------------------------------- |
| `image.webp`  | The wallpaper, same resolution as the source                                       |
| `depth.png`   | 8-bit grayscale depth map at the **same resolution**. White = near, black = far    |
| `config.json` | Shader settings. Created once with defaults and never overwritten, so tuned values stay |
| `thumb.webp`  | Small thumbnail for the preview's switcher (web only, not part of the pack)        |
| `bg.webp`     | Optional background layer, from `npm run bg` (below)                                |
| `loop.mp4`    | Optional video loop of the same picture, made with an AI tool: [VIDEO_LOOPS.md](VIDEO_LOOPS.md) |

`public/packs/index.json` lists all packs. The script rewrites it on every run.

**Model:** [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small), via its ONNX export `onnx-community/depth-anything-v2-small`, run with [transformers.js](https://github.com/huggingface/transformers.js).
**License:** the *Small* model is **Apache-2.0**, which allows commercial use. The Base, Large and Giant models are **CC-BY-NC-4.0 (non-commercial)**: don't switch to them for products you sell. Check the model card again before launch.

**If a depth map looks wrong** (switch on *Show depth map* in the preview to see it):

- An object's edge looks doubled or torn: re-run with a higher `--dilate` (e.g. 5), or lower *Movement* for that wallpaper.
- Background stretches next to a near object at full tilt: lower *Movement* for that wallpaper. Images with thin near objects in front of a far background (railings, fences) need less movement.
- A region at the wrong depth: regenerate the image with clearer foreground, midground and background layers. Glass, reflections, fog and thin wires confuse the model most.
- You can also paint over `depth.png` in any image editor. The shader just reads the gray value.

### Background layer (`npm run bg`)

When a near object slides at full tilt, it uncovers background the photo doesn't have. Without help the shader fills that gap by stretching the pixels next to the object (streaks). `npm run bg` paints what's probably behind each near object's edges and saves it as `bg.webp`; the shader then shows that in the gap instead, so the wallpaper can move further (up to 0.16) and still look clean.

```bash
npm run bg                       # every pack without an up-to-date bg.webp
npm run bg -- --only street      # some packs
npm run bg -- --force            # paint again
```

It marks the part of each near object that a tilt of up to 0.16 could slide off its background (from `depth.png`), and fills it with [LaMa](https://github.com/advimman/lama) inpainting (the `Carve/LaMa-ONNX` export, **Apache-2.0**) on the CPU with onnxruntime. The first run downloads the model, about 210 MB, to `.cache/models/lama`; then it's under a minute per pack. Nothing leaves the machine. `bg.webp` is 720 px wide: only the gaps ever show it. Run it again after `npm run depth` remakes a pack (the old one is then stale and `index.json` stops listing it). The preview's stress test has a toggle to compare with and without it.

### Depth: how far can it move?

At full tilt, near objects uncover background the photo doesn't have, and the shader stretches pixels across that gap. The more `movement`, the wider those smears. `lib/stretch.ts` runs the shader's ray-march on the CPU and measures the share of the image that's stretched at the worst full-tilt corner; a wallpaper's **safe movement** keeps it at or under 2.5% (set by eye: at ~3.9% the streaks show), up to 0.12 (with a background layer the gaps don't count, only slopes, up to 0.16). `npm run check:safe` reports it, `--tune` applies it (and the zoom it needs), and the preview's stress test shows the pixels in red. Images with clean depth (the sea, a wave against the sky) take a lot; thin near objects in front of a busy background (railings, a lantern on a wall) take little. With fit "smart", `--tune` also stops before the blurred bands grow past 15%.

To make the effect *feel* stronger without risk, raise `sensitivity` instead: the same shift, from less tilt.

### Safe zone check

```bash
npm run check:safe                  # every pack
npm run check:safe -- --only street # some packs
npm run check:safe -- --strict      # exit code 1 on any warning, for CI
npm run check:safe -- --fix         # detect every pack's subject again and write it to config.json
npm run check:safe -- --tune        # set every pack's movement to its safe limit (see Depth below)
```

**Subject:** `npm run depth` finds each image's subject in the depth map (what stands out from its surroundings or is near: a person, a car, a drop, a wave against the sky) and writes its box to `config.json` as `subject`. Ground along the bottom and framing at the edges (walls, a ceiling, a window frame) are left out, because cutting them is fine. It's a first guess: depth can't tell a splash from the water around it, so check the violet box in the preview and draw your own where it's wrong. When the box covers most of the image (rain on glass), there's no single subject and the pack gets fit `cover`.

**Fit:** with `fit: "smart"` (the default) the subject is never cut off, on any screen. When it doesn't fit, the view zooms out just enough and the screen past the image edges shows a blurred, darkened mirror of the image. When it fits, it looks exactly like `cover`, which always fills the screen with the image.

`check:safe` reports per pack whether the subject stays inside the safe zone, and how far smart fit zooms out on the worst phone. Above 15% the blurred bands get big: those images are worth outpainting:

```bash
npm run prep:outpaint -- --only hovercar
```

This writes `outpaint/<id>/canvas.png` (the image on a 1024 × 2048 canvas with the subject inside the safe zone, transparent where an AI outpainting tool should paint), `mask.png` and `guide.png`. Save the outpainted result as `images/<id>.png` and run `npm run depth -- --only <id>`: the image's size changed, so the subject is detected again. See [IMAGE_SPEC.md](IMAGE_SPEC.md).

## 2. Web preview

`/preview` shows each pack full-screen at 9:16:

- **Input:** mouse on desktop, gyroscope on phones, touch-drag when there's no gyroscope, and a slow auto-sway after 2 s without input.
- **Sliders:** Movement, Zoom, Smoothing and Up/down tilt, plus an Auto-sway toggle. The Effects sliders cover Light sweep, Neon glow and Fog. The current values are shown live as `config.json`.
- **Export config:** *Copy* or download `config.json`. To keep the values, save it over `public/packs/<name>/config.json`.
- **Show depth map:** draws the depth map with the same motion, to check its quality.
- **Stress test:** *Show stretched pixels* tints red where the depth breaks (pixels smeared across background a near object uncovers), and *Full left* / *Full right* hold the tilt there. It also shows the stretched share at full tilt and the wallpaper's safe Movement, with a button to use it.
- **Sensitivity:** how little you tilt for the full effect. Makes it feel stronger without moving pixels further.
- **Links:** `/preview?pack=<id>&screen=9x21&tilt=right&stress=1&safe=1&lock=1` opens a pack on a screen shape, holds the tilt, and turns on the overlays (each part optional).
- **Framing:** pick a screen shape (20:9 phone by default, also 16:9, 19.5:9, 21:9, foldable, tablet; desktop only, a phone uses its own screen). The crop map shows which part of the image is on screen at rest and what can come into view at full tilt. Click or drag on it to set `focusX` / `focusY`. The green **safe zone** is the part visible on every phone (16:9 to 21:9) even at full tilt, red marks the detected subject outside it, and violet is the subject box that smart fit keeps on screen. *Fit* switches between smart and cover; *Detect subject*, *Draw subject* (drag a box on the map) and *Whole image* set the box. *Safe zone on wallpaper* draws it on the wallpaper too. *Lock screen overlay* draws a status bar, clock and gesture bar on top.
- **Clean view:** hides all UI for screen recordings. Tap the wallpaper to bring it back.
- If Movement is too strong for the Zoom, a warning tells you the minimum Zoom.

### Testing the gyroscope on a phone

Browsers only send motion-sensor data to **HTTPS** pages, so `http://192.168.x.x:3000` from your phone won't get the gyroscope. The page falls back to touch-drag. Choose one of these:

- **Deploy to Vercel** (below) and open the `https://…vercel.app/preview` link on the phone. This is the easiest option.
- Or run `npx next dev --experimental-https -H 0.0.0.0`, open `https://<your-PC-IP>:3000/preview` on the phone and accept the certificate warning.

Android Chrome needs no permission prompt. iPhone Safari shows an **Enable motion** button.

## 3. Pack format: contract with the Android app

Each wallpaper is `image.webp` + `depth.png` + `config.json`:

```json
{
  "movement": 0.07, "zoom": 1.09, "smoothing": 0.1, "spring": 0, "autoSway": true,
  "vertical": 0.2, "sensitivity": 1.5, "focusDepth": 0.5, "dof": 0,
  "sheen": 0.5, "glow": 0.4, "fog": 0.4,
  "rain": 0, "surf": 0, "sparkle": 0, "leaves": 0, "fireflies": 0, "stars": 0,
  "light": 0, "ripple": 0, "dust": 0, "drift": 0,
  "spin": 0, "spinArea": [0.2, 0.3, 0.8, 0.45], "spinAngle": 0,
  "fall": 0, "fallArea": [0.4, 0.4, 0.6, 0.7],
  "flicker": 0, "traffic": 0, "flare": 0, "flareAt": [0.5, 0.2],
  "glass": 0, "glassArea": [0, 0, 1, 1],
  "wind": 0, "windArea": [0.3, 0.3, 0.7, 0.7], "petals": 0,
  "snow": 0, "snowFront": 1, "frost": 0, "frostArea": [0, 0, 1, 1],
  "fireworks": 0, "midnight": 0, "clock": 0, "clockArea": [0.35, 0.45, 0.65, 0.6],
  "mist": 0, "mistArea": [0, 0.4, 1, 1], "drone": 0, "overcharge": 0, "powerArea": [0, 0.2, 1, 1],
  "lantern": 0, "lanternArea": [0.35, 0.3, 0.65, 0.5], "puddles": 0, "puddleArea": [0, 0.6, 1, 1],
  "hover": 0, "carArea": [0.1, 0.4, 0.9, 0.7], "carLights": [0.2, 0.65, 0.5, 0.7, 0.8, 0.65, 0.4, 0.6, 0.7, 0.6],
  "engine": 0, "boost": 0, "paint": 0,
  "tapRipple": 0, "tapRippleFlat": 0.5, "petalBurst": 0, "neonPulse": 0, "sparks": 0, "gravity": 0,
  "steam": 0, "steamArea": [0, 0, 1, 1], "haze": 0, "hazeArea": [0, 0.3, 1, 1], "trail": 0, "touchGlow": 0, "wake": 0,
  "dayNight": 0, "horizon": 0.5,
  "skyLanterns": 0, "starHeart": 0, "heartAt": [0.5, 0.27], "villageLights": 0, "treeAt": [0.7, 0.65], "lakeArea": [0, 0.7, 1, 0.9],
  "timeStop": 0, "countdown": 0, "blizzard": 0, "sleigh": 0, "bioTrail": 0, "moonGlow": 0, "waveSurge": 0, "dolphin": 0, "bloodMoon": 0, "starRain": 0,
  "smoke": 0, "smokeAt": [0.5, 0.5], "curlAt": [0.45, 0.44], "crestAt": [0.6, 0.4],
  "accretion": 0, "infall": 0, "jets": 0, "holeArea": [0.35, 0.4, 0.65, 0.57],
  "cockpit": 0, "radarArea": [0.4, 0.85, 0.6, 0.96], "stormAt": [0.6, 0.6], "warp": 0, "cityLights": 0, "globeArea": [0.2, 0.33, 0.8, 0.67], "homeAt": [0.5, 0.45],
  "nightLights": 0, "planetGlow": 0, "supernova": 0, "planetBig": [0.3, 0.45, 0.7, 0.7], "planetMid": [0.4, 0.35, 0.6, 0.45], "planetSmall": [0.45, 0.3, 0.55, 0.34], "crystalBreath": 0, "crystalPulse": 0, "aurora": 0, "crystalAt": [0.5, 0.35], "ringFlow": 0, "ringPulse": 0, "ringSize": 2, "meteors": 0, "visorAt": [0.5, 0.5],
  "wipeDepth": 0.65, "wipeRefreezeSec": 9, "wipeRadius": 0.075, "touchDepth": 0.5,
  "burstDepth": 0.02, "burstRiseSec": 0.7, "burstLifeSec": 2.4, "burstChargeMs": 1500,
  "unlockZoom": 0.1,
  "focusX": 0.5, "focusY": 0.5,
  "fit": "smart", "subject": [0, 0, 1, 1]
}
```

| Key         | Meaning                                                                                                                                                     |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `movement`  | Shift at full tilt, in UV units (0.03 = 3% of the image). Pixels at `focusDepth` stay still, nearer and farther ones move in opposite directions: at the default mid-depth the nearest and farthest move ±movement/2. |
| `zoom`      | Scale-up so shifted edges stay off-screen. To avoid stretched edges, keep `movement × max(focusDepth, 1 − focusDepth) <= (1 - 1/zoom) / 2` (`minZoom()` in `lib/motion.ts`). |
| `smoothing` | Easing per 60 fps frame, 0–1. Lower = smoother and slower. Formula below.                                                                                  |
| `spring`    | 0 = plain easing. Above 0 the motion is a damped spring: quicker to start, swings a little past where the tilt stops and settles back (0.5 ≈ 9% overshoot), never past full tilt. Higher = bouncier. |
| `focusDepth` | The depth that stays still, 0 = far, 1 = near (default 0.5). At the subject's depth (its grey level in `depth.png`), the subject stays put and the world turns around it. Away from 0.5 needs more `zoom`. |
| `dof`       | Depth of field, 0–1: what's nearer or farther than `focusDepth` goes soft, like a camera focused on the subject. 0 = off. Static, but 9 image reads per pixel. |
| `autoSway`  | Gentle automatic motion when there has been no input for 2 s.                                                                                              |
| `vertical`  | Share of the motion used for up/down tilt, 0–1. Applied to the y offset before the shader. 0 = left/right only.                                           |
| `sensitivity` | Full effect at 8° / sensitivity of phone rotation (1.5 ≈ 5.3°). Stronger feel without more pixel shift. |
| `sheen`     | Light sweep: a diagonal band of light on near objects that slides with the tilt. 0 = off.                                                                  |
| `glow`      | Neon glow: bright, saturated pixels pulse slowly. 0 = off. **Animates constantly.**                                                                        |
| `fog`       | Haze drifting through the far distance only. 0 = off. **Animates constantly.**                                                                             |
| `rain`      | Rain streaks at mid and far depth, hidden behind near objects. 0 = off. **Animates constantly.**                                                          |
| `surf`      | Bands of light rolling in over glowing blue/cyan water, from far to near along the depth map. 0 = off. **Animates constantly.**                           |
| `sparkle`   | Glints twinkling and drifting on glowing blue/cyan water. 0 = off. **Animates constantly.**                                                               |
| `leaves`    | Autumn leaves tumbling down at three depths, hidden behind near objects (the front layer passes in front of everything). 0 = off. **Animates constantly.** |
| `fireflies` | Glowing dots that wander and blink at two depths, brighter in shadow, never over the open sky. 0 = off. **Animates constantly.**                         |
| `stars`     | Stars in the dark far sky (depth ≈ 0) twinkle, and a shooting star crosses the upper sky every 8 s. 0 = off. **Animates constantly.**                    |
| `light`     | Tilt light: the depth map's slope shades each surface for a light from the upper left that swings with the tilt, and a highlight slides over shiny ones (water, bright pixels). Outlines are left alone. 0 = off. Changes with the tilt only. |
| `ripple`    | Water ripples: blue/cyan water (and bright reflections on it, like a moon path) shifts a few px in a flowing pattern, and the reflections glitter. 0 = off. **Animates constantly.** |
| `dust`      | Soft out-of-focus specks just in front of the scene, lit by the colours around them. The front layer is nearer than anything, so it moves the most with the tilt. 0 = off. **Animates constantly.** |
| `drift`     | The far sky (depth ≈ 0: clouds, nebulae) slowly billows. 0 = off. **Animates constantly.** |
| `spin`      | The disk in `spinArea` turns, its inner part faster (a black hole's accretion disk); dark pixels (the hole) stay put. Higher = faster. 0 = off. **Animates constantly.** |
| `spinArea`, `spinAngle` | The spin disk: `[x0, y0, x1, y1]` (0–1 from the top-left) is the ellipse before it's turned by `spinAngle` degrees (−90..90, + = clockwise). Drawn on the preview's crop map (Draw disk). |
| `fall`      | Waterfall: the light, white water inside `fallArea` falls, with streaks of foam. 0 = off. **Animates constantly.** |
| `fallArea`  | `[x0, y0, x1, y1]` (0–1 from the top-left): where `fall` happens (Draw waterfall). |
| `flicker`   | Now and then a small neon patch buzzes (dips a little for a third of a second; only lights that glow against a darker area), warm lamps waver softly like flames (never the sky: a moon or the sun stays steady). 0 = off. **Animates constantly.** |
| `traffic`   | Lights of flying cars crossing the far city in lanes at a few depths, hidden behind nearer buildings. 0 = off. **Animates constantly.** |
| `flare`     | Lens flare from the light at `flareAt`: a glow around it and lens ghosts on the line through the screen centre, swinging against the tilt. 0 = off. Changes with the tilt only. |
| `flareAt`   | `[x, y]` (0–1 from the top-left): the sun or moon the flare comes from (Place light). |
| `glass`     | Rain on glass: drops slide down a pane over `glassArea` with trails, small ones come and go, and each bends the view behind it like a lens. 0 = off. **Animates constantly.** |
| `glassArea` | `[x0, y0, x1, y1]` (0–1 from the top-left): where the glass is (Draw glass). |
| `wind`      | Wind: hair, cloth, grass and leaves inside `windArea` sway, a wave running along the wind with a flutter on top and gusts. The box's edges stay put, its middle moves most. 0 = off. **Animates constantly.** |
| `windArea`  | `[x0, y0, x1, y1]` (0–1 from the top-left): what the wind moves (Draw wind). Draw it over the loose part (the hair below the head, a dress's hem), not the whole figure. |
| `petals`    | Pink cherry blossom petals drift down at three depths, hidden behind near objects. 0 = off. **Animates constantly.** |
| `snow`, `frost`, `fireworks`, `midnight`, `clock` | Winter effects, some with touch: see `WALLPAPER_PARAMS.md` |
| `tapRipple`, `petalBurst`, `neonPulse`, `sparks`, `gravity`, `steam`, `haze`, `trail`, `touchGlow`, `wake`, `skyLanterns`, `starHeart`, `villageLights`, `timeStop`, `countdown`, `blizzard`, `sleigh`, `smoke`, `bioTrail`, `moonGlow`, `waveSurge`, `dolphin`, `bloodMoon`, `starRain`, `accretion`, `infall`, `jets`, `cockpit`, `warp`, `cityLights`, `nightLights`, `planetGlow`, `supernova`, `crystalBreath`, `crystalPulse`, `aurora`, `ringFlow`, `ringPulse`, `meteors` | Touch channel effects (no app update needed): see `WALLPAPER_PARAMS.md` |
| `mist`, `drone`, `overcharge`, `lantern`, `puddles`, `hover`, `engine`, `boost`, `paint` | Swipe, tap and hold effects: see `WALLPAPER_PARAMS.md` |
| `unlockZoom`| Extra zoom the wallpaper starts at when it appears, easing out to `zoom` over 0.9 s, with depth: near things start a little larger than far ones (like a camera pulling back). 0 = off. On Android: play it on unlock (`onVisibilityChanged(true)`). |
| `focusX`, `focusY` | Framing: the image point (0–1, 0 = left / top) the crop is centred on when the screen's aspect differs from the image's. 0.5 = centre. The shader stops the crop early if the tilt would run off the image edge. Pass to the shader as `uFocus = (focusX, 1 − focusY)`. |
| `fit` | `"smart"`: the subject is never cut off; zooms out with a blurred fill when needed, otherwise the same as cover. `"cover"`: always fill the screen. Shader: `uFit` = 1 / 0. |
| `subject` | `[x0, y0, x1, y1]`, 0–1 from the top-left: the part smart fit keeps on screen. `[0, 0, 1, 1]` = the whole image. Shader: `uSubject = (x0, 1 − y1, x1, 1 − y0)`. |

Missing keys fall back to the defaults above, so older config files still work.

**Battery:** with every effect marked **Animates constantly** at 0, the image only changes while the offset is moving (tilt, or auto-sway when it's on), so Android can skip frames once the offset has settled. With any of them on, it has to draw every frame. 30 fps is plenty for them.

## Porting to Android (OpenGL ES)

**Building the app with a coding assistant?** Give it [ANDROID_HANDOFF.md](ANDROID_HANDOFF.md) (e.g. as `CLAUDE.md` in the Android repo). It has everything below in one self-contained file, plus the rules and a "done when" checklist.

**To hand everything over:** `npm run android:export` writes `android-dev/`, to share as a zip: `CLAUDE.md` (a note on the package, then the handoff), `assets/` (shader and packs, ready for `app/src/main/assets/`) and `reference/` (the web code to port from, plus `frames/`). The frames are the preview's own renders of every pack at 1080 × 2400, at rest and at full left/right tilt with the animated effects off, and once with effects, so the Android side has a correct answer to compare with. Rendering them builds the app and uses headless Chrome or Edge (`CHROME_PATH` if it isn't found) and takes a few minutes; `-- --no-frames` skips them. Run it again after any change to the shader, packs or handoff.

To make the Android wallpaper look the same as the preview:

1. **Fragment shader:** use `public/shaders/parallax.frag` as-is. It's GLSL ES 1.00, and its comments explain every uniform, including how to compute `uCover` for the screen aspect and `uFocus` from the config.
2. **Vertex shader:** use a full-screen quad, where `vUv` runs 0..1 with (0,0) at the bottom-left:
   ```glsl
   attribute vec2 aPosition;   // -1..1
   varying vec2 vUv;
   void main() { vUv = aPosition * 0.5 + 0.5; gl_Position = vec4(aPosition, 0.0, 1.0); }
   ```
   Android bitmaps are top-down. Flip the image when uploading, or use `vUv.y = 1.0 - …`, so the image isn't upside down.
3. **Textures:** `GL_LINEAR` filtering and `GL_CLAMP_TO_EDGE` on both. Don't apply sRGB conversion: upload the bytes as-is, like the web does.
   - The images are **not power-of-two** (e.g. 941×1672). On OpenGL ES 2.0 that means **no mipmaps and no `GL_REPEAT`**, or the texture is incomplete and draws black. Mipmaps on the image (`GL_LINEAR_MIPMAP_LINEAR`) are fine only with an ES 3.0 context.
   - `depth.png` is grey stored as RGB. The shader reads only `.r`, so upload it like any other bitmap.
   - `uBlur` is a third texture for the smart-fit fill: halve the image with filtering (`Bitmap.createScaledBitmap(…, true)`) until it's at most 32 px wide. `GL_LINEAR`, `GL_CLAMP_TO_EDGE`, no mipmaps.
   - A pack with `loop.mp4` (`"loop": true` in `index.json`) plays it in place of the image: see *Video loop* in [ANDROID_HANDOFF.md](ANDROID_HANDOFF.md).
   - `uBg` is a fourth, the background layer: `bg.webp` when `index.json` has `"bg": true` for the pack (then `uHasBg = 1.0`), uploaded like the image. Without one, bind the image there too and set `uHasBg = 0.0`.
   - Images are under 2048 px on each side, so they fit every phone's `GL_MAX_TEXTURE_SIZE`.
4. **Motion:** port `lib/motion.ts`. It has no web dependencies, and the key parts are:
   - **Tilt from the gyroscope's rotation speed, not absolute angles.** Absolute angles become unreliable for left/right tilt when the phone is held upright. On Android, use `Sensor.TYPE_GYROSCOPE` (rad/s, convert to deg/s). Its x axis is up/down tilt (`beta` on the web) and its y axis is left/right tilt (`gamma`). Every sensor event:
     - Ignore rates under 1°/s (sensor noise).
     - `range = 8° / sensitivity`.
     - `rotX += rateY · dt`, `rotY += rateX · dt`, each clamped to ±range.
   - **Offset:** `offset = rot / range`, so `range` degrees of rotation give full movement. Then `offset.y *= vertical`.
   - **Re-centering:** every frame, `rot *= exp(−dt/5)`, so the wallpaper drifts back to centre within a few seconds of holding the phone still.
   - **Activity:** rotation faster than 4°/s counts as input and pauses auto-sway.
   - **Effects:** the shader needs `uTime` in seconds, wrapped as `time % 1000`, plus `uSheen`, `uGlow`, `uFog`, `uRain`, `uSurf`, `uSparkle`, `uLeaves`, `uFireflies`, `uStars`, `uLight`, `uRipple`, `uDust`, `uDrift`, `uSpin`, `uFall`, `uFlicker`, `uTraffic`, `uFlare`, `uGlass`, `uWind` and `uPetals` from the config, and the areas `uSpinArea`, `uSpinAngle`, `uFallArea`, `uFlareAt`, `uGlassArea` and `uWindArea` (conversions in the shader header). Unlock zoom: `uUnlock = 1 + unlockZoom · (1 − easeOutCubic(t / 0.9 s))`, where t is the time since the wallpaper became visible, and `uZoom = zoom`.
   - **Parallax** is a 12-step ray-march through the depth map, then 5 halvings of the step where it met the surface (clean edges at full tilt) and a gap fill that shows background, not stretched edge pixels, where a near object uncovers what the photo doesn't have (see the shader). If it's slow on low-end phones, lower `STEPS` to 8.
   - **Fallback:** on phones without a gyroscope, the web uses absolute tilt angles instead. See `setOrientation` in `lib/motion.ts`.
   - **Smoothing:** `a = 1 − (1 − smoothing)^(dt·60)`, then `offset += (target − offset) · a` every frame. This doesn't depend on the frame rate.
   - **Auto-sway:** after 2 s of no input, fade in over 1.5 s to `x = sin(t·0.55)·0.85`, `y = sin(t·0.37 + 1.3)·0.35`.
   - **Sign:** +x means "viewer moved right". Far pixels move with the viewer and near pixels against. Flip the sign if it feels backwards on the device, and tell us so the web matches.

### Live wallpaper setup (Android side)

The web has no equivalent for this part, so here's the checklist:

- **Service:** a `WallpaperService` whose `Engine` runs a GL thread with an OpenGL ES 2.0 (or 3.0) context on the engine's `SurfaceHolder`. `GLSurfaceView` doesn't attach to a wallpaper surface out of the box: either use the common pattern of a `GLSurfaceView` subclass whose `getHolder()` returns the engine's `SurfaceHolder`, or create the EGL context yourself.
- **Loading a pack:** read `config.json` and merge it over the defaults (missing keys = default). Decode `image.webp`, `depth.png` (and `bg.webp`, if the pack has one) with `BitmapFactory`, upload with `GLUtils.texImage2D`, then `recycle()` the bitmaps.
- **Visibility:** in `onVisibilityChanged(true)`, register the gyroscope (`SENSOR_DELAY_GAME`), start rendering and play the unlock zoom. In `onVisibilityChanged(false)`, unregister the sensor and pause rendering. This is the biggest battery saver.
- **Render mode:** continuous (target 30 fps) while any animated effect is on. Otherwise render only while the offset is still moving (see **Battery** above).
- **Resize:** in `onSurfaceChanged`, call `glViewport` and recompute `uCover` from the new width/height.
- **Orientation:** the tilt maths assume the phone is upright (portrait). If the launcher rotates to landscape, swap the gyro axes based on `Display.getRotation()`, or keep the tilt as-is if the launcher is portrait-only.
- **Time:** keep `uTime` as `(elapsedRealtime / 1000.0) % 1000.0`. The wrap causes one tiny jump in the animations every ~16 minutes, which is not noticeable.
- **Compare with the web:** open `/preview` with the same pack and the same config side by side. Both run the same shader, so they should look the same.

## Deploy (free)

**Vercel (recommended):** push this repo to GitHub, import it at [vercel.com/new](https://vercel.com/new) and keep the defaults. Every push redeploys. The packs in `public/packs/` are served as static files. Run `npm run depth` locally and commit the results, because Vercel doesn't run the model.

GitHub Pages only hosts fully static files. That works for this preview, but the later platform (orders, dashboard) will need a server, so Vercel is the better fit.

## Project structure

```
images/                    source wallpapers (input to npm run depth)
scripts/depth/generate.mjs depth map + pack generator
scripts/depth/background.mjs  npm run bg: the background layer (bg.webp) behind near objects' edges
public/packs/<name>/       generated packs + index.json
public/shaders/parallax.frag  shared fragment shader (web + Android)
lib/motion.ts              input -> smoothed offset (port this to Android)
lib/crop.ts                framing (same maths as the shader), safe zone, subject detection
lib/stretch.ts             where the depth breaks: the shader's ray-march on the CPU, safe movement
scripts/check-safe-zone.mjs  npm run check:safe: is each pack's subject on screen on every phone?
scripts/prep-outpaint.mjs    npm run prep:outpaint: canvas + mask for outpainting to 1024 × 2048
lib/packs.ts               pack types and file paths
components/DepthViewer.tsx reusable three.js viewer
app/preview/               the preview page and its controls
app/page.tsx               placeholder home page (store comes later)
```

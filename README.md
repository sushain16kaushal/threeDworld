# Depth Wallpapers

3D depth ("fluid") wallpapers that move as you tilt your phone. This repo has:

- **Depth map generator**: `scripts/depth/`. Turns each image in `/images` into a wallpaper pack.
- **Web preview**: `/preview`. A three.js page that shows the parallax effect with mouse, gyroscope or auto-sway, plus sliders to tune and export `config.json`.
- **The shared shader**: `public/shaders/parallax.frag`. The same GLSL file runs on the web and in the Android live wallpaper.

It's a Next.js app, so the store and dashboard can be added later as more pages.

## Quick start

Requires Node 20 or newer.

```bash
npm install
npm run depth        # images/*.png  ->  public/packs/<name>/
npm run dev          # open http://localhost:3000/preview
```

## 1. Depth maps

Put the wallpapers in `/images` as PNG, JPG or WebP, vertical 9:16. Then run:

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

`public/packs/index.json` lists all packs. The script rewrites it on every run.

**Model:** [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small), via its ONNX export `onnx-community/depth-anything-v2-small`, run with [transformers.js](https://github.com/huggingface/transformers.js).
**License:** the *Small* model is **Apache-2.0**, which allows commercial use. The Base, Large and Giant models are **CC-BY-NC-4.0 (non-commercial)**: don't switch to them for products you sell. Check the model card again before launch.

**If a depth map looks wrong** (switch on *Show depth map* in the preview to see it):

- An object's edge looks doubled or torn: re-run with a higher `--dilate` (e.g. 5), or lower *Movement* for that wallpaper.
- Background stretches next to a near object at full tilt: lower *Movement* for that wallpaper. Images with thin near objects in front of a far background (railings, fences) need less movement.
- A region at the wrong depth: regenerate the image with clearer foreground, midground and background layers. Glass, reflections, fog and thin wires confuse the model most.
- You can also paint over `depth.png` in any image editor. The shader just reads the gray value.

## 2. Web preview

`/preview` shows each pack full-screen at 9:16:

- **Input:** mouse on desktop, gyroscope on phones, touch-drag when there's no gyroscope, and a slow auto-sway after 2 s without input.
- **Sliders:** Movement, Zoom, Smoothing and Up/down tilt, plus an Auto-sway toggle. The Effects sliders cover Light sweep, Neon glow and Fog. The current values are shown live as `config.json`.
- **Export config:** *Copy* or download `config.json`. To keep the values, save it over `public/packs/<name>/config.json`.
- **Show depth map:** draws the depth map with the same motion, to check its quality.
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
  "movement": 0.07, "zoom": 1.09, "smoothing": 0.1, "autoSway": true,
  "vertical": 0.2, "sheen": 0.5, "glow": 0.4, "fog": 0.4,
  "rain": 0, "surf": 0, "sparkle": 0, "unlockZoom": 0.1
}
```

| Key         | Meaning                                                                                                                                                     |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `movement`  | Shift at full tilt, in UV units (0.03 = 3% of the image). Pixels at mid-depth stay still, while the nearest and farthest move ±movement/2 in opposite directions. |
| `zoom`      | Scale-up so shifted edges stay off-screen. To avoid stretched edges, keep `movement / 2 <= (1 - 1/zoom) / 2`.                                              |
| `smoothing` | Easing per 60 fps frame, 0–1. Lower = smoother and slower. Formula below.                                                                                  |
| `autoSway`  | Gentle automatic motion when there has been no input for 2 s.                                                                                              |
| `vertical`  | Share of the motion used for up/down tilt, 0–1. Applied to the y offset before the shader. 0 = left/right only.                                           |
| `sheen`     | Light sweep: a diagonal band of light on near objects that slides with the tilt. 0 = off.                                                                  |
| `glow`      | Neon glow: bright, saturated pixels pulse slowly. 0 = off. **Animates constantly.**                                                                        |
| `fog`       | Haze drifting through the far distance only. 0 = off. **Animates constantly.**                                                                             |
| `rain`      | Rain streaks at mid and far depth, hidden behind near objects. 0 = off. **Animates constantly.**                                                          |
| `surf`      | Bands of light rolling in over glowing blue/cyan water, from far to near along the depth map. 0 = off. **Animates constantly.**                           |
| `sparkle`   | Glints twinkling and drifting on glowing blue/cyan water. 0 = off. **Animates constantly.**                                                               |
| `unlockZoom`| Extra zoom the wallpaper starts at when it appears, easing out to `zoom` over 0.9 s. 0 = off. On Android: play it on unlock (`onVisibilityChanged(true)`). |

Missing keys fall back to the defaults above, so older config files still work.

**Battery:** with `glow`, `fog`, `rain`, `surf` and `sparkle` at 0, the image only changes while the offset is moving (tilt, or auto-sway when it's on), so Android can skip frames once the offset has settled. With any of them on, it has to draw every frame. 30 fps is plenty for them.

## Porting to Android (OpenGL ES)

To make the Android wallpaper look the same as the preview:

1. **Fragment shader:** use `public/shaders/parallax.frag` as-is. It's GLSL ES 1.00, and its comments explain every uniform, including how to compute `uCover` for the screen aspect.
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
   - Images are under 2048 px on each side, so they fit every phone's `GL_MAX_TEXTURE_SIZE`.
4. **Motion:** port `lib/motion.ts`. It has no web dependencies, and the key parts are:
   - **Tilt from the gyroscope's rotation speed, not absolute angles.** Absolute angles become unreliable for left/right tilt when the phone is held upright. On Android, use `Sensor.TYPE_GYROSCOPE` (rad/s, convert to deg/s). Its x axis is up/down tilt (`beta` on the web) and its y axis is left/right tilt (`gamma`). Every sensor event:
     - Ignore rates under 1°/s (sensor noise).
     - `rotX += rateY · dt`, `rotY += rateX · dt`, each clamped to ±8°.
   - **Offset:** `offset = rot / 8°`, so 8° of rotation gives full movement. Then `offset.y *= vertical`.
   - **Re-centering:** every frame, `rot *= exp(−dt/5)`, so the wallpaper drifts back to centre within a few seconds of holding the phone still.
   - **Activity:** rotation faster than 4°/s counts as input and pauses auto-sway.
   - **Effects:** the shader needs `uTime` in seconds, wrapped as `time % 1000`, plus `uSheen`, `uGlow`, `uFog`, `uRain`, `uSurf` and `uSparkle` from the config. Unlock zoom: `uZoom = zoom · (1 + unlockZoom · (1 − easeOutCubic(t / 0.9 s)))`, where t is the time since the wallpaper became visible.
   - **Parallax** is a 12-step ray-march through the depth map (see the shader). If it's slow on low-end phones, lower `STEPS` to 8.
   - **Fallback:** on phones without a gyroscope, the web uses absolute tilt angles instead. See `setOrientation` in `lib/motion.ts`.
   - **Smoothing:** `a = 1 − (1 − smoothing)^(dt·60)`, then `offset += (target − offset) · a` every frame. This doesn't depend on the frame rate.
   - **Auto-sway:** after 2 s of no input, fade in over 1.5 s to `x = sin(t·0.55)·0.6`, `y = sin(t·0.37 + 1.3)·0.35`.
   - **Sign:** +x means "viewer moved right". Far pixels move with the viewer and near pixels against. Flip the sign if it feels backwards on the device, and tell us so the web matches.

### Live wallpaper setup (Android side)

The web has no equivalent for this part, so here's the checklist:

- **Service:** a `WallpaperService` whose `Engine` runs a GL thread with an OpenGL ES 2.0 (or 3.0) context on the engine's `SurfaceHolder`. `GLSurfaceView` doesn't attach to a wallpaper surface out of the box: either use the common pattern of a `GLSurfaceView` subclass whose `getHolder()` returns the engine's `SurfaceHolder`, or create the EGL context yourself.
- **Loading a pack:** read `config.json` and merge it over the defaults (missing keys = default). Decode `image.webp` and `depth.png` with `BitmapFactory`, upload with `GLUtils.texImage2D`, then `recycle()` the bitmaps.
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
public/packs/<name>/       generated packs + index.json
public/shaders/parallax.frag  shared fragment shader (web + Android)
lib/motion.ts              input -> smoothed offset (port this to Android)
lib/packs.ts               pack types and file paths
components/DepthViewer.tsx reusable three.js viewer
app/preview/               the preview page and its controls
app/page.tsx               placeholder home page (store comes later)
```

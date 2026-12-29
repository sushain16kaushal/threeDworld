# Android handoff package

From the web repo, commit `39104a5` plus uncommitted changes, 2026-12-29. Don't edit these files here: changes are made in the web repo and
exported again (`npm run android:export`).

| Folder / file | What to do with it |
|---|---|
| `ANDROID_UPDATE_SUMMARY.md` | **Read this first:** the latest update on one page. |
| `CLAUDE.md` | Put it in the root of the Android repo. It's the full spec: rules, uniforms, motion maths, lifecycle and a "done when" checklist. A coding assistant reads it automatically. |
| `assets/` | Copy into `app/src/main/assets/`. Load from there, not from `res/drawable` (drawables get rescaled). |
| `assets/shaders/parallax.frag` | The fragment shader. Use it byte for byte. |
| `assets/packs/` | 32 wallpapers. `index.json` lists them; each has `image.webp`, `depth.png` and `config.json`, and `bg.webp` (the background layer) / `loop.mp4` (a video loop) where `index.json` has `"bg": true` / `"loop": true`. |
| `reference/touch/` | The touch effects, moment by moment, to compare with. |
| `reference/` | The web code the Android side ports from (motion, framing, how the uniforms are set). Not shipped in the app. |
| `reference/frames/` | How each wallpaper must look on a 1080 × 2400 phone: at rest, at full left and right tilt, and with effects. Compare the Android render with these (see the top of CLAUDE.md). |

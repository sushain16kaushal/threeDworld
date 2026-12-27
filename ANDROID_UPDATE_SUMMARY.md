# Android update: three touch wallpapers

For the Android developer and their coding assistant. This page says what to build and in what order. The full spec of each
effect is in `CLAUDE.md` (the three "New" sections at the top); the code to port is in `reference/`. All paths are inside
this package (`android-dev/`).

**Release it as versionCode 12 or higher.** The released app (v1.1.9, versionCode 11) has none of this: its code sets
neither the new uniforms nor the new touches. It does have the frost and firework touches this builds on.

## What the user gets

| Wallpaper | Tap | Swipe | Hold about 2.5 s, then let go | By itself |
|---|---|---|---|---|
| `cybercity-overlook` | A drone comes and sweeps its light | Clears the mist | Lights surge, blackout, back district by district | Mist rolls |
| `cybercity-street` | On the lantern: out / lit. On the street: a ripple | On the street: a trail of ripples | Surge and blackout; a burning lantern stays lit | |
| `cybercity-hovercar` | On the car: engine on / asleep | On the car: next paint (4, then its own) | The city rushes past | Car floats, leans with the tilt |

## Steps

1. **Copy** `assets/` over `app/src/main/assets/`. The shader goes in byte for byte. New since your last package:
   `shaders/parallax.frag`, `config.json` of `cybercity-street` and `cybercity-hovercar`, `bg.webp` of `cybercity-hovercar`.
2. **Port `reference/lib/interact.ts`** as a whole to Kotlin (one class, `TouchEffects`, plus a few functions). It has no web
   dependencies. Keep every constant: the shader has the same numbers.
3. **Port one line of `reference/lib/crop.ts`**: `cropWindow` treats `fit` as `"cover"` while `hover` is above 0. Without it,
   touches on the hovercar land in the wrong place.
4. **Add the new config keys** with their defaults (`DEFAULT_CONFIG` in `reference/lib/motion.ts`).
5. **Set the new uniforms** every frame (next section).
6. **Send touches** to `down`, `move`, `up`, `cancel` (section after that).
7. **Compare** with `reference/touch/` and go through the checklist.

## New uniforms

`reference/components/DepthViewer.tsx` sets all of them: search for the name.

| Uniform | Type | Value | Used by |
|---|---|---|---|
| `uMist` | float | `mist` | overlook |
| `uMistArea`, `uPowerArea`, `uPuddleArea` | vec4 | the area as `(x0, 1 − y1, x1, 1 − y0)` | overlook, street |
| `uLanternArea`, `uCarArea` | vec4 | the area as `((x0 + x1) / 2, 1 − (y0 + y1) / 2, (x1 − x0) / 2, (y1 − y0) / 2)` | street, hovercar |
| `uDrone` | vec4 | `(x, y, light * config.drone, 1 + bank)`, all 0 when `drone` is null | overlook |
| `uPower` | vec2 | `(power.charge, power.outage)` | overlook, street |
| `uLantern` | vec2 | `(config.lantern, lanternOut)`. Can be below 0: don't clamp | street |
| `uRings` | vec4[6] | `(x, y, age, strength * config.puddles)` per ring | street |
| `uHover` | float | `hover`, but 0 when the pack has no `bg.webp` | hovercar |
| `uCar` | vec4 | `(car.x, car.y, car.roll, car.grow)` | hovercar |
| `uDrive` | vec4 | `(car.engine, car.headlights, car.charge * config.boost, car.boost * config.boost)` | hovercar |
| `uPaint` | vec4 | `(car.paintFrom, car.paint, car.spread, car.direction)` | hovercar |
| `uCarLights` | vec2[5] | `carLights` in pairs, each `(x, 1 − y)` | hovercar |

`uWipe` (from the frost) now also clears the mist: upload it when `update()` returns true, as before.

## Order of calls

Every frame, on the render thread. `now` is in milliseconds, `dt` in seconds, and touches must use the same clock:

```kotlin
val wipeChanged = touch.update(dt, now)
if (config.hover > 0f) touch.updateCar(dt, now, offset, config)  // offset = this frame's uOffset
// then set the uniforms above, then draw
```

Touches, handed over to the render thread:

```kotlin
val sx = event.x / width
val sy = event.y / height
val screen = Point(sx, event.y / width)          // both axes in screen WIDTHS
val offsetNow = offset.copy()                    // as it was at this touch
val at = { depth: Float -> touchToImage(sx, sy, depth, offsetNow, screenAspect, imageAspect, config) }
when (event.actionMasked) {
    MotionEvent.ACTION_DOWN   -> touch.down(screen, at, config, now)
    MotionEvent.ACTION_MOVE   -> touch.move(screen, at, config)
    MotionEvent.ACTION_UP     -> touch.up(now)
    MotionEvent.ACTION_CANCEL -> touch.cancel()
}
```

`down` / `move` / `up` / `cancel` also do the frost and the fireworks, so they replace the calls you have for those.

## Easy to get wrong

- **`screen.y` is divided by the width**, not the height. Otherwise swipes start too early or too late.
- **A hold is noticed in `update()`**, not in `up()`. Keep drawing while a finger is down, or it never starts.
- **Keep drawing** while `mist` or `hover` is above 0, `drone` isn't null, `power`, a ring or `lanternOut` is still changing.
- **Turn touches on** (`setTouchEventsEnabled(true)`) when any of `frost`, `fireworks`, `mist`, `drone`, `overcharge`, `lantern`,
  `puddles` is above 0, or `hover` together with `engine`, `boost` or `paint`: `hasTouch()` in `interact.ts`.
- **Same wallpaper hidden and shown again:** keep the `TouchEffects`, so the paint and the lantern stay as the user left them.
  **Another wallpaper:** call `reset()` or make a new one.
- **Launchers often take the long press** and send `ACTION_CANCEL`. The charge then fades with no blackout or boost: that's
  right. Tell us on which phones a hold doesn't get through.
- **Speed:** the hovercar is the heaviest wallpaper so far (it marches the depth map twice inside the car's box). Check it on
  the budget phone first, and tell us if it drops below 30 fps instead of changing the shader.

## Pictures to compare with

1080 × 2400, made with the website's own shader and touch code. Moving parts (traffic, the float) differ a little; the look and
the framing shouldn't.

| Folder | Pictures |
|---|---|
| `reference/touch/cybercity-overlook/` | mist wiped, drone, charged, blackout, power coming back |
| `reference/touch/cybercity-street/` | lantern out, ripple, ripple trail, charged, blackout with the lantern lit and out, power coming back |
| `reference/touch/cybercity-hovercar/` | full tilt both ways, engine on and asleep, paint washing over, the 4 paints, charged, 0.25 s and 0.9 s after letting go |

`reference/frames/cybercity-hovercar/`: `rest`, `left` and `right` are with `hover` at 0, so they show the old framing with
blurred bands above and below. With `hover` on there must be none: compare with `effects.webp`.

## Done when

- [ ] Overlook: a swipe clears the mist right under the finger, a tap brings the drone there, a hold ends in a blackout
- [ ] Street: a tap on the lantern puts it out, another lights it. Ripples start under the finger, also while tilted, and never
      show on the planter or the people
- [ ] Street: in a blackout a burning lantern stays lit; put out first, everything goes dark except the moon
- [ ] Hovercar: no blurred bands, the whole car on screen, no trace of the car where it was before it moved
- [ ] Hovercar: a tap makes the headlights blink twice, a second tap puts it to sleep
- [ ] Hovercar: each swipe over the car is one new paint, spreading the way the finger went; the lights keep their colour
- [ ] Hovercar: letting go after a hold sends the city rushing past, without scratches or hard lines in the blur
- [ ] A page swipe on the launcher leaves nothing stuck half-charged
- [ ] Every other wallpaper looks as before
- [ ] 30 fps on the budget phone, and nothing is drawn while the wallpaper is hidden

## Releasing it

`versionCode` 12 or higher, same keystore. Then send the web side the link, `versionName`, `versionCode`, size, release notes and
the SHA-256 **of the APK**. That is the text inside `Auradepth-vX.Y.Z.apk.sha256`, not a hash of that small file: for v1.1.9
the website got the wrong one of the two, and the app refuses to install an update whose hash doesn't match.

# Android update: touch channels

For the Android developer and their coding assistant. This page says what to build and in what order. Paths are inside this
package (`android-dev/`).

**Release it as versionCode 13 or higher.** `/api/shader` will ask for 13 (`minAppVersionCode`), so v1.2.0 (versionCode 12) keeps
the shader it has and shows every wallpaper as before.

## Why

Until now every touch effect needed its own code in the app. From this version the app feeds three general inputs, and
`/api/shader` says which config keys use them. A new touch effect is then only GLSL and a config value: **no new APK**.

| Channel | What the app does | Uniforms | Config keys now |
|---|---|---|---|
| `wipeKeys` | A finger draws on a mask, which fades again | `uWipe` (exists) | `frost`, `steam`, `haze`, `trail`, `blizzard`, `bioTrail`, `starRain`, `aurora`, `meteors` |
| `burstKeys` | A tap sets off a burst, holding makes it bigger | `uBursts[4]` (exists) | `fireworks`, `tapRipple`, `petalBurst`, `neonPulse`, `sparks`, `gravity`, `timeStop`, `sleigh`, `smoke`, `countdown`, `skyLanterns`, `starHeart`, `villageLights`, `moonGlow`, `waveSurge`, `dolphin`, `bloodMoon`, `starRain`, `infall`, `jets`, `warp`, `cityLights`, `planetGlow`, `supernova`, `crystalPulse`, `aurora`, `ringPulse`, `meteors` |
| `touchKeys` | The finger is followed | `uTouch`, `uTouchVel` (**new**) | `touchGlow`, `wake`, `timeStop` |
| `clockKeys` | The time is kept up to date | `uClockHands` (exists) | `clock` |

A channel is on for a wallpaper while **any** of its keys is above 0 in the config. Read the lists from the server: never
write the key names into the code, or the next effect needs an APK again.

## Steps

1. **Copy** `assets/` over `app/src/main/assets/`, the shader byte for byte.
2. **Read `interactive`** from `/api/shader` and save it with the shader it came with:

   ```json
   "interactive": {
     "wipeKeys": ["frost", "steam", "haze", "trail", "blizzard", "bioTrail", "starRain", "aurora", "meteors"],
     "burstKeys": ["fireworks", "tapRipple", "petalBurst", "neonPulse", "sparks", "gravity", "timeStop", "sleigh", "smoke", "countdown", "skyLanterns", "starHeart", "villageLights", "moonGlow", "waveSurge", "dolphin", "bloodMoon", "starRain", "infall", "jets", "warp", "cityLights", "planetGlow", "supernova", "crystalPulse", "aurora", "ringPulse", "meteors"],
     "touchKeys": ["touchGlow", "wake", "timeStop"],
     "clockKeys": ["clock"]
   }
   ```

   The bundled shader needs its own copy of this and of the lists in `uniforms`, `defaults` and `animatedKeys`. If `interactive` is
   missing, use `frost` / `fireworks` / none / `clock`. Ignore lists you don't know.
3. **Port the changes in `reference/lib/interact.ts`**: `uses`, `hasTouch`, `pointer`, `updatePointer`, and `down`, `move`, `up`, `cancel`,
   `reset`, `update`, `wipeTo` and `stamp`. Where it reads `INTERACTIVE`, use the lists from step 2.
4. **Set the new uniforms** every frame, after `update(dt, now)`:

   | Uniform | Type | Value |
   |---|---|---|
   | `uTouch` | vec4 | `(pointer.x, pointer.y, pointer.presence, pointer.age)` |
   | `uTouchVel` | vec2 | `(pointer.vx, pointer.vy)` |

   Add both to the names the config can never set. Every other new uniform comes from the config through the generic code you have:
   `steamArea`, `hazeArea` and `lakeArea` are in `areaBounds`; `smokeAt`, `heartAt`, `treeAt`, `curlAt` and `crestAt` are in `points`.
5. **Use the pack's numbers** instead of constants (`defaults` has them for packs that don't set them):

   | Key | Default | What it is |
   |---|---|---|
   | `wipeDepth` | 0.65 | Depth for `touchToImage` when wiping |
   | `wipeRefreezeSec` | 9 | Seconds until a wiped spot is back |
   | `wipeRadius` | 0.075 | Radius of the stroke, in UV across the image |
   | `burstDepth` | 0.02 | Depth for `touchToImage` of a tap |
   | `burstRiseSec` | 0.7 | The `age` a burst starts at when the finger lifts |
   | `burstLifeSec` | 2.4 | A burst ends at `burstRiseSec + burstLifeSec` |
   | `burstChargeMs` | 1500 | Holding this long gives the biggest burst |
   | `touchDepth` | 0.5 | Depth for `touchToImage` of the live finger |

6. **Turn touches on or off** (`setTouchEventsEnabled`, on the main thread) again when a new shader arrives, not only when the
   wallpaper changes: the new lists can switch a channel on.

## Winter moments (29 December 2026)

The six winter wallpapers got touch effects on the channels above, and the snow falls more naturally. **No code of their own:** the
new shader, the configs and the lists are enough.

| Wallpaper | Touch | What happens |
|---|---|---|
| `winter-window` | Draw | Wipes the frost off, as before, without the bright rim |
| `winter-window` | Tap the lantern | Out, or lit again (the version 12 `lantern` code) |
| `winter-clocktower` | Hold | The snow and the second hand stop; tilting looks between the flakes. Letting go: the snow rushes and the clock glows like a bell stroke. A tap stops them for about 3 s |
| `winter-couple` | Tap | A paper lantern rises from the village up to the finger, mirrored in the lake. A few small ones always drift |
| `winter-couple` | Hold 1.5 s | Stars join into a heart. Letting go: it beats twice, the stars fall, and a crowd of lanterns rises |
| `winter-couple` | Tap the Christmas tree | The village goes dark and lights up again from the tree, house by house |
| `winter-skyline` | Hold | The city's lights fill from the bottom up. Letting go: a volley of fireworks |
| `winter-santa` | Tap the moon / the chimney | The sleigh flies past / a puff of smoke |
| `winter-cabin` | Swipe / tap the chimney | A snowstorm that settles into stars in about 14 s / a puff of smoke |

`timeStop` is in two lists: it needs the burst and `uTouch`. `uTouch.w` (age) must keep counting after the finger lifts.

## Glowing sea (`water-wave`, 30 December 2026)

On the channels above, so the new shader, config and lists are enough.

| Touch | What happens |
|---|---|
| Drag | The water glows blue where the finger stirs it, for about 4 s |
| Tap the moon | It flares, its light runs down the water, then up the wave from its foot to its tip |
| Hold still 1.5 s | The scene dims and the wave fills with light. Letting go: glowing spray flies off its tip |
| Tap the water (also on `water-shoreline`) | A glowing dolphin leaps out of it; taps in a row make a pod |
| Hold the moon 1.5 s | It turns red, and the whole scene with it. Letting go: back to blue in about 5 s |
| Swipe over the sky | Stars fall that way and light up the water where they land |

**One small optional change in the app:** port `rest`, `STILL_KEYS`, `SWIPED`, `DRAG_DRAIN` and `weakestSlot` from
`reference/lib/interact.ts` (in `down`, `move`, `releaseCharge` and `update`). A drag then sets off neither the wave nor a dolphin, and taps
don't cut off a red moon. Without it, letting go after a drag over the water does set one off: it looks fine, so this **doesn't raise `minAppVersionCode`**.

## Black hole and spaceship window (31 December 2026)

**Nothing to build** for an app with the touch channels (versionCode 13): the new shader, configs and lists from the server are enough.
`minAppVersionCode` stays 13. New config keys: `holeArea`, `globeArea` and `radarArea` are in `areaCenter`, `homeAt` and `stormAt` in
`points`, `accretion` and `cockpit` in `animatedKeys`. The shader now also reads `wipeRefreezeSec` as `uWipeRefreezeSec`, a plain number like any other.

| Wallpaper | Touch | What happens |
|---|---|---|
| `space-blackhole` | None | The disk breathes, hot clumps go round in it |
| `space-blackhole` | Tap | An asteroid spirals in from the finger, the disk flares up |
| `space-blackhole` | Hold 1.5 s | The sky is pulled in. Letting go: two jets shoot out of the poles |
| `space-blackhole` | Drag | A trail of glowing plasma |
| `space-window` | None | The console's graphs and radar run, lightning flashes in the storm |
| `space-window` | Tap the planet | Night falls from India outwards, the cities light up, then day comes back |
| `space-window` | Hold or tap the console | Red alert, then a jump through space. Longer after a hold |

## Nebula, crystals and astronaut (31 December 2026)

**Nothing to build** here either. `planetBig`, `planetMid` and `planetSmall` are in `areaCenter`, `crystalAt` and `visorAt` in `points`, `nightLights`,
`crystalBreath` and `ringFlow` in `animatedKeys`. `ringSize` has a default (2). `aurora` and `meteors` are in two lists: they read swipes off the mask.

| Wallpaper | Touch | What happens |
|---|---|---|
| `space-nebula` | None | The city lights below twinkle |
| `space-nebula` | Tap a planet | The air around it lights up; on the one below, its cities do |
| `space-nebula` | Tap the sky / hold 1.5 s | A small star explodes / a supernova |
| `space-nebula` | Drag | Stardust, as before |
| `space-crystals` | None | The crystals glow, each in its own time |
| `space-crystals` | Tap | Light runs from crystal to crystal |
| `space-crystals` | Hold 1.5 s | The crystals charge. Letting go: a beam, then an aurora |
| `space-crystals` | Drag | The finger's light, as before |
| `space-astronaut` | None | Saturn's rings go round and glint |
| `space-astronaut` | Tap Saturn | Light runs round the rings |
| `space-astronaut` | Tap the sky / swipe / hold 1.5 s | A meteor / some, that way / a shower, mirrored in the visor |

## Day and night (`anime-sakura`)

A swipe turns the sunset into night (down or left) or day (up or right), and it stays there. This one needs code in the app, because
the time has to outlast the touch. **It doesn't raise `minAppVersionCode`:** an app without it never sets `uTimeOfDay`, so it stays 0
and the picture is as it was. Build it into the same APK if you can, or a later one.

- Port `timeOfDay`, `timeTarget`, `daySwipe`, `swipeDay` and `dropCharge` from `reference/lib/interact.ts`, and their lines in `down`,
  `move`, `up`, `cancel`, `reset` and `update`. It is on while `dayNight` is above 0 in the config (also for `hasTouch`).
- Set `uTimeOfDay` (float, -1 to 1) every frame, after `update(dt, now)`. Add it to the names the config can never set.
- `ACTION_CANCEL` (the launcher took the swipe) leaves the time where it got to. Another wallpaper starts at 0 again.
- A swipe drops the petals a tap would have thrown.
- Keep drawing until `timeOfDay` has reached its target.
- Swiping down or up opens the launcher's panels on many phones. Sideways works there too, also while the home screen's page turns.

## No more ripples (30 December 2026)

Nothing to build. `tapRipple`, `wake` and `puddles` are off in every wallpaper: `water-wave`, `water-splash`, `water-shoreline`,
`water-droplet`, `nature-lotus` and `cybercity-street`. The code for them stays, the configs just don't use it.

## Easy to get wrong

- **`mist`, `drone`, `overcharge`, `lantern`, `puddles`, `engine`, `boost` and `paint` aren't in the lists.** They keep the code they have
  from version 12. A pack can use both kinds.
- **Keep drawing** while the mask is fading, a burst is in the air, a finger is down, or `pointer.presence` is above 0. `haze` is in
  `animatedKeys`: it never stops.
- **`uTouch.z` fades out** over 0.6 s after the finger lifts, and after `ACTION_CANCEL` too. Don't set it to 0 at once.
- **`ACTION_CANCEL`:** call `cancel()`. A tap that became a page swipe must not set anything off.
- **`fireworksNow` stays** the source of `uFireworks`. The shader now draws a tap's firework only while `uFireworks` is above 0: that is
  always so on a pack with `fireworks`.
- **Shader compile time.** The shader is about 20% longer, and the winter moments add more. Setting effects a pack has at 0 to constants before compiling,
  as the website does (`lib/shaderVariant.ts`), cuts most of it. Measure compile and link on the budget phone when a new one arrives. If the
  wallpaper freezes for long, compile on a shared GL context, or cache the program with `glGetProgramBinary`, and tell us the numbers.

## Which wallpaper does what

| Effect | Wallpapers |
|---|---|
| Petal burst | `anime-sakura`, `anime-shrine`, `anime-island` |
| Neon pulse | `cybercity-skyline` |
| Sparks | `nature-fox`, `nature-stag`, `nature-oak`, `nature-arch`, `anime-rooftop` |
| Steamed glass (drag) | `cybercity-window`, `space-window`, `water-raindrops` |
| Haze (drag) | `nature-stag`, `nature-oak` |
| Stardust trail (drag) | `anime-station`, `space-nebula`, `space-blackhole` |
| Finger light | `space-crystals`, `anime-shrine` |

`reference/frames/` is from before this update. There are none for `winter-cabin`, and `cybercity-window`, `space-window`,
`water-raindrops`, `nature-stag` and `nature-oak` now have steam or haze that the frames don't show.

## Done when

- [ ] Each effect in the table starts right under the finger, also while the phone is tilted
- [ ] A test config with a made-up key works: add `"fooKeyTest"` to `burstKeys` in a fake `/api/shader` answer and set it to 1 in a pack. A
      tap must fill `uBursts` without any code change
- [ ] Frost, fireworks, the clock and the version 12 touches (overlook, street, hovercar) work as before
- [ ] A page swipe or a long press taken by the launcher leaves nothing stuck
- [ ] A new shader while the wallpaper is showing turns touches on without setting the wallpaper again
- [ ] Without `interactive` in the answer, frost, fireworks and the clock still work
- [ ] 30 fps on the budget phone with four bursts in the air, and nothing is drawn while the wallpaper is hidden

## Releasing it

`versionCode` 13 or higher, same keystore. Then send the web side the link, `versionName`, `versionCode`, size, release notes and the
SHA-256 **of the APK** itself, not of the small `.sha256` file.

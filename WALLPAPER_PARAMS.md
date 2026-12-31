# Wallpaper Parameters

Every wallpaper and the parameters it uses, taken from `public/packs/<id>/config.json`.
The defaults come from `DEFAULT_CONFIG` in `lib/motion.ts` (the same values are in `scripts/depth/generate.mjs`).

**Bold** = differs from the default.

---

## 1. Parameter reference (defaults)

### Motion / camera
| Parameter | Default | Range | What it does |
|---|---|---|---|
| `movement` | `0.07` | 0 – 0.12 | How far pixels shift at full tilt, in UV units (0.07 = 7% of the image). Per wallpaper up to its safe limit: `npm run check:safe` |
| `zoom` | `1.09` | ≥ 1 | Scales the image up so the shifted edges stay off-screen. 1 = no zoom |
| `smoothing` | `0.1` | 0 – 1 | Easing per frame at 60 fps. Lower = smoother and slower |
| `spring` | `0` | 0 – 1 | 0 = plain easing. Above 0 the motion is a damped spring: quicker to start, swings a little past where the tilt stops and settles back (0.5 ≈ 9% overshoot), never past full tilt. Higher = bouncier |
| `vertical` | `0.2` | 0 – 1 | Share of movement used for up/down tilt. 0 = left/right only |
| `autoSway` | `true` | true / false | Slow automatic figure-of-eight motion when there has been no input for a while |
| `sensitivity` | `1.5` | 0.5 – 3 | How little you tilt for the full effect: full at 8° / sensitivity (1.5 ≈ 5.3°). Stronger feel, same pixel shift, so nothing more breaks |
| `focusDepth` | `0.5` | 0 – 1 | The depth that stays still (0 = far, 1 = near). Set it to the subject's grey level in depth.png: the subject stays put and the world turns around it. Away from 0.5 needs more zoom (see the edge rule) |

### Static effects (don't animate)
| Parameter | Default | Range | What it does |
|---|---|---|---|
| `sheen` | `0.5` | 0 – 1 | Light sweep over near objects that follows the tilt (moves only when you tilt) |
| `dof` | `0` | 0 – 1 | Depth of field: what's nearer or farther than `focusDepth` goes soft, like a camera focused on the subject. 9 image reads per pixel while on |
| `light` | `0` | 0 – 1 | Tilt light: surfaces (from the depth map's slope) catch a light that swings with the tilt, highlights slide over shiny ones. Outlines left alone |
| `flare` | `0` | 0 – 1 | Lens flare from the sun / moon at `flareAt`: a glow and lens ghosts that swing against the tilt |
| `flareAt` | `[0.5, 0.2]` | 2 × 0 – 1 | `[x, y]` from the top-left: where the flare's light is (preview: Place light) |

### Animated effects (always running, use battery)
| Parameter | Default | Range | What it does |
|---|---|---|---|
| `glow` | `0.4` | 0 – 1 | Neon lights pulse |
| `fog` | `0.4` | 0 – 1 | Drifting haze in the far distance |
| `rain` | `0` | 0 – 1 | Rain streaks, hidden behind near objects |
| `surf` | `0` | 0 – 1 | Bands of light rolling in over glowing water, from far to near |
| `sparkle` | `0` | 0 – 1 | Twinkling glints drifting on glowing water |
| `leaves` | `0` | 0 – 1 | Autumn leaves tumbling down at three depths, hidden behind near objects |
| `fireflies` | `0` | 0 – 1 | Glowing dots that wander and blink, brighter in shadow, not over the open sky |
| `stars` | `0` | 0 – 1 | Stars in the dark far sky twinkle, plus a shooting star every 8 s |
| `ripple` | `0` | 0 – 1 | Water ripples, and bright reflections on it (a moon path) glitter |
| `dust` | `0` | 0 – 1 | Soft out-of-focus specks just in front of the scene, moving the most with the tilt |
| `drift` | `0` | 0 – 1 | The far sky (clouds, nebulae) slowly billows |
| `spin` | `0` | 0 – 1 | The disk in `spinArea` turns, the inner part faster (a black hole's); dark pixels stay put. Higher = faster |
| `spinArea` | `[0.2, 0.3, 0.8, 0.45]` | 4 numbers | The disk as an ellipse `[x0, y0, x1, y1]` before `spinAngle` turns it (preview: Draw disk) |
| `spinAngle` | `0` | −90 – 90 | Turns the disk, degrees, + = clockwise |
| `fall` | `0` | 0 – 1 | Waterfall: the white water inside `fallArea` falls, with streaks of foam |
| `fallArea` | `[0.4, 0.4, 0.6, 0.7]` | 4 × 0 – 1 | Where `fall` happens (preview: Draw waterfall) |
| `flicker` | `0` | 0 – 1 | Neon signs now and then glitch, warm lamps flicker like flames (not in the sky: moon and sun stay steady) |
| `traffic` | `0` | 0 – 1 | Lights of flying cars crossing the far city, behind the buildings |
| `glass` | `0` | 0 – 1 | Rain on glass: drops slide down over `glassArea` and bend the view behind |
| `glassArea` | `[0, 0, 1, 1]` | 4 × 0 – 1 | Where the glass is (preview: Draw glass) |
| `wind` | `0` | 0 – 1 | Wind: hair, cloth, grass and leaves inside `windArea` sway, with gusts. The box's edges stay put, its middle moves most |
| `windArea` | `[0.3, 0.3, 0.7, 0.7]` | 4 × 0 – 1 | What `wind` moves (preview: Draw wind). Draw it over the loose part (hair below the head, a dress's hem), not the whole figure |
| `petals` | `0` | 0 – 1 | Pink cherry blossom petals drift down at three depths, hidden behind near objects |
| `snow` | `0` | 0 – 1 | Snow at six depths, in gusts, hidden behind near objects, big soft flakes in front. Lamps light the flakes near them |
| `snowFront` | `1` | 0 – 1 | Depth of the nearest flakes. 1 = in front of everything; below a window frame's depth keeps the snow outside |
| `frost` | `0` | 0 – 1 | Frost on the glass in `frostArea`. **Touch:** a finger wipes it off, it freezes over again in 9 s |
| `frostArea` | `[0, 0, 1, 1]` | 4 × 0 – 1 | Where the frosted glass is (preview: Draw frost) |
| `fireworks` | `0` | 0 – 1 | Fireworks in the far sky, behind everything. **Touch:** a tap sets one off there, holding (up to 1.5 s) makes it bigger |
| `midnight` | `0` | 0 – 1 | `fireworks` at this strength for the first 5 minutes after midnight (preview: Test midnight) |
| `clock` | `0` | 0 – 1 | Clock hands with the phone's time on a blank face |
| `clockArea` | `[0.35, 0.45, 0.65, 0.6]` | 4 × 0 – 1 | The box around the round clock face (preview: Draw clock) |
| `mist` | `0` | 0 – 1 | Mist rolls over the city in `mistArea`, behind near objects. **Touch:** a swipe clears it, it closes again in 9 s |
| `mistArea` | `[0, 0.4, 1, 1]` | 4 × 0 – 1 | Where the mist is (preview: Draw mist) |
| `drone` | `0` | 0 – 1 | **Touch:** a tap calls a drone that sweeps its searchlight and leaves. The value is the light's strength |
| `overcharge` | `0` | 0 – 1 | **Touch:** holding still makes the lights in `powerArea` surge; letting go after about 1.4 s or more blacks them out, then they come back |
| `powerArea` | `[0, 0.2, 1, 1]` | 4 × 0 – 1 | What `overcharge` powers (preview: Draw power). Leave the moon out; its top third fades, except on towers |
| `lantern` | `0` | 0 – 1 | **Touch:** a tap on the lantern puts it out, with its light on what's around it; another tap lights it. While it burns it stays lit in a blackout |
| `lanternArea` | `[0.35, 0.3, 0.65, 0.5]` | 4 × 0 – 1 | The box around the lantern (preview: Draw lantern) |
| `puddles` | `0` | 0 – 1 | **Touch:** a finger on the wet ground makes rings that bend the reflections; a swipe leaves a trail of them |
| `puddleArea` | `[0, 0.6, 1, 1]` | 4 × 0 – 1 | The wet ground (preview: Draw puddles). Its top must be the horizon (eye level). Needs flat ground whose depth is about 0.86 at the bottom |
| `hover` | `0` | 0 – 1 | The vehicle in `carArea` floats by itself and leans with the tilt, as its own layer. The picture then always fills the screen (`fit` is ignored) and the vehicle is drawn small enough to fit. Needs `bg.webp`; `engine`, `boost` and `paint` need this above 0. **Animates constantly** |
| `carArea` | `[0.1, 0.4, 0.9, 0.7]` | 4 × 0 – 1 | The box right around the vehicle (preview: Draw car). It must be nearer than what's around it: depth above 0.41, above 0.7 in the lowest quarter |
| `carLights` | 5 points | 10 × 0 – 1 | `x, y` of three thrusters, then two headlights. Edited in `config.json` only |
| `engine` | `0` | 0 – 1 | **Touch:** a tap on the vehicle starts its engine (0 = off, else on), another puts it to sleep |
| `boost` | `0` | 0 – 1 | **Touch:** holding charges; letting go after about 1.4 s or more sends the city rushing past |
| `paint` | `0` | 0 – 1 | **Touch:** a swipe over the vehicle gives it the next colour: sunset, neon magenta, ice cyan, midnight violet, its own (0 = off, else on) |

### Touch channel effects
The app gets which of these uses which channel from `/api/shader`, so new ones need no app update.

| Parameter | Default | Range | What it does |
|---|---|---|---|
| `tapRipple` | `0` | 0 – 1 | **Tap:** rings spread over the water and bend the picture |
| `tapRippleFlat` | `0.5` | 0 – 1 | 0 = round rings, 1 = flat, like water seen from low down. From 0.3 the far sky stays still |
| `petalBurst` | `0` | 0 – 1 | **Tap:** a puff of cherry blossom petals |
| `neonPulse` | `0` | 0 – 1 | **Tap:** a ring of light spreads and brightens the neon it passes |
| `sparks` | `0` | 0 – 1 | **Tap:** warm glowing sparks scatter and float up |
| `gravity` | `0` | 0 – 1 | **Tap:** a wave of bent light runs through space, behind what's nearer than `burstDepth` |
| `steam` | `0` | 0 – 1 | Steamed-up glass in `steamArea`. **Drag:** wipes it off, it comes back |
| `steamArea` | `[0, 0, 1, 1]` | 4 × 0 – 1 | Where the steamed-up glass is (preview: Draw steam) |
| `haze` | `0` | 0 – 1 | Haze in the scene's own light drifts through `hazeArea`. **Drag:** parts it. **Animates constantly** |
| `hazeArea` | `[0, 0.3, 1, 1]` | 4 × 0 – 1 | Where the haze is (preview: Draw haze) |
| `trail` | `0` | 0 – 1 | **Drag:** a trail of glowing stardust |
| `touchGlow` | `0` | 0 – 1 | **Touch:** a light follows the finger and shines on the surfaces around it |
| `wake` | `0` | 0 – 1 | **Drag:** the water follows the finger and ripples around it |
| `dayNight` | `0` | 0 – 1 | **Swipe:** down or left turns a sunset picture into night, up or right into day. It stays there until the next swipe or another wallpaper. The sun is at `flareAt`. Needs `bg.webp` |
| `horizon` | `0.5` | 0 – 1 | Where the sky ends for `dayNight`, `blizzard`, `dolphin` and `starRain`, from the top |
| `timeStop` | `0` | 0 – 1 | **Hold:** the snow and the second hand stop; letting go, they rush on and the clock in `clockArea` glows. A tap stops them for about 3 s. Needs `snow` |
| `skyLanterns` | `0` | 0 – 1 | **Tap:** a paper lantern rises from the far shore of `lakeArea` up to the finger; after a whole `starHeart`, a crowd. **Animates constantly** (a few always drift) |
| `starHeart` | `0` | 0 – 1 | **Hold (1.5 s):** stars join into a heart at `heartAt`; let go and it beats, then the stars fall |
| `heartAt` | `[0.5, 0.27]` | 2 × 0 – 1 | Middle of the heart (preview: Place heart) |
| `villageLights` | `0` | 0 – 1 | **Tap the tree** at `treeAt`: the warm lights go out and come back from the tree, house by house |
| `treeAt` | `[0.7, 0.65]` | 2 × 0 – 1 | Middle of the lit tree (preview: Place tree) |
| `lakeArea` | `[0, 0.7, 1, 0.9]` | 4 × 0 – 1 | The lake that mirrors the lanterns and the heart, or the open water dolphins leap from (preview: Draw lake) |
| `countdown` | `0` | 0 – 1 | **Hold:** the lights in `powerArea` fill from the bottom up; letting go fires a volley. Needs `fireworks` |
| `blizzard` | `0` | 0 – 1 | **Swipe:** a snowstorm hides the view and settles into a starry sky. Use a big `wipeRadius` |
| `sleigh` | `0` | 0 – 1 | **Tap the moon** at `flareAt`: a sleigh flies past it with gold dust |
| `smoke` | `0` | 0 – 1 | Smoke from the chimney at `smokeAt`. **Tap it:** a thick puff. **Animates constantly** |
| `smokeAt` | `[0.5, 0.5]` | 2 × 0 – 1 | The chimney's mouth (preview: Place chimney) |
| `bioTrail` | `0` | 0 – 1 | **Drag:** the water glows blue where the finger stirs it, and goes out again |
| `moonGlow` | `0` | 0 – 1 | **Tap the moon** at `flareAt`: it flares, its light runs down the water and up the wave around `curlAt` |
| `waveSurge` | `0` | 0 – 1 | **Hold still:** the scene dims and the wave around `curlAt` fills with light; letting go throws glowing spray off `crestAt`. A drag doesn't charge it |
| `dolphin` | `0` | 0 – 1 | **Tap the water:** a glowing dolphin leaps out of it. Taps in a row make a pod. It leaps from the point of `lakeArea` nearest to the tap: draw that over open water. Needs `horizon` |
| `bloodMoon` | `0` | 0 – 1 | **Hold the moon** at `flareAt`: it turns red and the scene with it; letting go, it fades back over `burstLifeSec` |
| `starRain` | `0` | 0 – 1 | **Swipe over the sky:** stars fall that way and light up the water where they land. Needs `horizon`, and `wipeRefreezeSec` of at least 4 |
| `curlAt` | `[0.45, 0.44]` | 2 × 0 – 1 | Middle of the hollow under the curling wave (preview: Place hollow) |
| `crestAt` | `[0.6, 0.4]` | 2 × 0 – 1 | Tip of the wave's lip (preview: Place tip) |
| `accretion` | `0` | 0 – 1 | The disk in `spinArea` breathes and hot clumps go round in it. **Animates constantly** |
| `infall` | `0` | 0 – 1 | **Tap:** an asteroid spirals into the black hole in `holeArea` and the disk flares up. A drag doesn't drop one: needs `wipeRadius` of at least 0.065, and `trail` or another drag effect |
| `jets` | `0` | 0 – 1 | **Hold:** the black hole pulls the sky in; letting go, two jets shoot out of its poles, square to `spinAngle`. Set `burstLifeSec` to 4.5 |
| `holeArea` | `[0.35, 0.4, 0.65, 0.57]` | 4 × 0 – 1 | The black disc, without its glow (preview: Draw hole) |
| `cockpit` | `0` | 0 – 1 | A spaceship's console at work: graphs, the radar in `radarArea`, lightning at `stormAt`. **Animates constantly** |
| `radarArea` | `[0.4, 0.85, 0.6, 0.96]` | 4 × 0 – 1 | The round radar screen (preview: Draw radar) |
| `stormAt` | `[0.6, 0.6]` | 2 × 0 – 1 | Middle of the storm on the planet (preview: Place storm) |
| `warp` | `0` | 0 – 1 | **Hold or tap the console** (below the top of `powerArea`): a jump through space, longer after a hold. Needs `globeArea`; set `burstLifeSec` to 4.5 |
| `cityLights` | `0` | 0 – 1 | **Tap the planet** in `globeArea`: night falls from `homeAt`, its cities light up, then day comes back. Set `burstLifeSec` to 4.5 |
| `globeArea` | `[0.2, 0.33, 0.8, 0.67]` | 4 × 0 – 1 | The planet, without its glow (preview: Draw planet) |
| `homeAt` | `[0.5, 0.45]` | 2 × 0 – 1 | Where the city lights start (preview: Place home) |
| `nightLights` | `0` | 0 – 1 | The city lights on the planet below `horizon` twinkle. **Animates constantly** |
| `planetGlow` | `0` | 0 – 1 | Tap a planet (planetBig, planetMid, planetSmall): the air around it lights up. Tap the one below `horizon`: its cities do. |
| `supernova` | `0` | 0 – 1 | Tap the open sky: a small star explodes. Hold: a supernova, its shell spreads through the sky. |
| `planetBig` | `[0.3, 0.45, 0.7, 0.7]` | 4 × 0 – 1 | A planet, [x0, y0, x1, y1] (0..1, top-left origin). |
| `planetMid` | `[0.4, 0.35, 0.6, 0.45]` | 4 × 0 – 1 | A second one, the same. |
| `planetSmall` | `[0.45, 0.3, 0.55, 0.34]` | 4 × 0 – 1 | A third one, the same. |
| `crystalBreath` | `0` | 0 – 1 | Glowing crystals brighten and dim, each in its own time. **Animates constantly** |
| `crystalPulse` | `0` | 0 – 1 | Tap: light runs from the finger from crystal to crystal. |
| `aurora` | `0` | 0 – 1 | Hold: the crystals charge; let go: a beam from crystalAt opens an aurora in the sky above `horizon`. |
| `crystalAt` | `[0.5, 0.35]` | 2 × 0 – 1 | Tip of the biggest crystal, [x, y] (0..1, top-left origin). |
| `ringFlow` | `0` | 0 – 1 | A planet's rings go round and glint: spinArea is their inner edge, turned by spinAngle. **Animates constantly** |
| `ringPulse` | `0` | 0 – 1 | Tap the planet in globeArea or its rings: light runs round the rings. |
| `ringSize` | `2` | 1 – 10 | The rings' outer edge, as a multiple of spinArea. |
| `meteors` | `0` | 0 – 1 | Tap the sky above `horizon`: a meteor. Swipe: some, that way. Hold: a shower. They light up visorAt. |
| `visorAt` | `[0.5, 0.5]` | 2 × 0 – 1 | What mirrors the meteors, [x, y] (0..1, top-left origin). |
| `wipeDepth` | `0.65` | 0 – 1 | Layer a drag lands on. Steam: things more than about 0.15 below it in depth are behind the glass, 1 = steam over everything. Keep the default with `frost` |
| `wipeRefreezeSec` | `9` | 0.5 – 60 | Seconds until what was wiped is back (or the trail is gone) |
| `wipeRadius` | `0.075` | 0.01 – 0.3 | Half the stroke's width, as a share of the picture's width |
| `burstDepth` | `0.02` | 0 – 1 | Layer a tap lands on. Petals, sparks and gravity are hidden by what's nearer |
| `burstRiseSec` | `0.7` | 0 – 10 | **Set 0 for every tap effect except `fireworks`** |
| `burstLifeSec` | `2.4` | 0.1 – 10 | Seconds a tap's effect lasts |
| `burstChargeMs` | `1500` | 100 – 10000 | Holding this long gives the biggest burst |
| `touchDepth` | `0.5` | 0 – 1 | Layer of `touchGlow` and `wake` |

A pack with `fireworks` or `midnight` keeps `burstDepth`, `burstRiseSec` and `burstLifeSec` at their defaults. With `timeStop` or `skyLanterns` too
(`winter-clocktower`, `winter-couple`), `burstRiseSec` is 0 and `burstLifeSec` at least 3.1: a tap's firework then climbs before it bursts.

### Intro animation
| Parameter | Default | Range | What it does |
|---|---|---|---|
| `unlockZoom` | `0.1` | 0 – ~0.3 | Extra zoom the wallpaper settles from when it appears (unlock / wallpaper change), with depth: near things start a little larger than far ones. 0 = off |

### Framing
| Parameter | Default | Range | What it does |
|---|---|---|---|
| `focusX` | `0.5` | 0 – 1 | Image point the crop is centred on, left (0) to right (1), when the screen is a different shape than the image |
| `focusY` | `0.5` | 0 – 1 | The same, top (0) to bottom (1) |
| `fit` | `"smart"` | smart / cover | smart: the subject is never cut off (zooms out with a blurred fill when needed, else same as cover). cover: always fill the screen |
| `subject` | `[0, 0, 1, 1]` | 4 × 0 – 1 | Box `[x0, y0, x1, y1]` (from the top-left) that smart fit keeps on screen. Detected from the depth map by `npm run depth` |

> On a 20:9 phone (1080×2400) a 941×1672 image with zoom 1.09 shows ~73% of its width and ~92% of its height,
> so ~13% is cut off each side. focusX can move that window by about ±10% of the image width.
> The shader stops the window early so the tilt never runs off the image. All packs use the centre (0.5, 0.5) for now.
> With fit "smart", the subject box is kept on screen on every phone; `npm run check:safe` shows how far each pack zooms out.

> **Depth rule:** at full tilt, near objects uncover background the photo doesn't have and those pixels get stretched.
> Keep the stretched share at or under 2.5% (`lib/stretch.ts`): `npm run check:safe` gives each wallpaper's safe movement,
> `--tune` applies it, and the preview's *Stress test* shows the stretched pixels in red.
> A pack with a background layer (`bg.webp`, `npm run bg`) shows painted background in those gaps instead,
> so only slopes count and its safe movement goes up to 0.16 (up to 0.12 without).

> **Edge rule:** `movement × max(focusDepth, 1 − focusDepth)` (`movement × 0.5` at the default focus depth) must be ≤ `(1 − 1/zoom) / 2`, otherwise the edge pixels get stretched into view.
> If you raise `movement`, raise `zoom` too. (`edgeCheck()` in `lib/motion.ts`)

---

## 2. Quick comparison (all wallpapers)

### Motion

| Wallpaper | movement | zoom | smoothing | spring | vertical | sensitivity | autoSway | focusDepth | dof | unlockZoom | bg layer |
|---|---|---|---|---|---|---|---|---|---|---|---|
| *Default* | 0.07 | 1.09 | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | no |
| Anime Island | **0.065** | **1.08** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Anime Rooftop | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Anime Sakura | **0.09** | **1.109** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Anime Shrine | **0.085** | **1.103** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Anime Station | **0.08** | **1.097** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Cybercity Hovercar | 0.07 | **1.086** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Cybercity Overlook | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Cybercity Skyline | **0.09** | **1.109** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Cybercity Street | **0.09** | **1.109** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Cybercity Window | **0.08** | **1.097** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Nature Arch | 0.07 | **1.086** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Nature Fox | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Nature Lotus | 0.07 | **1.086** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Nature Oak | 0.07 | **1.086** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Nature Stag | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Space Astronaut | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Space Blackhole | **0.085** | **1.103** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Space Crystals | **0.095** | **1.115** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Space Nebula | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Space Window | **0.09** | **1.109** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Water Droplet | **0.05** | **1.063** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Water Raindrops | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Water Shoreline | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Water Splash | **0.09** | **1.109** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Water Wave | **0.11** | **1.18** | 0.1 | **0.5** | **0.45** | 1.5 | true | **0.34** | **0.7** | 0.1 | yes |
| Winter Clocktower | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Winter Couple | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Winter Santa | **0.15** | **1.22** | 0.1 | 0 | 0.2 | 1.5 | **false** | **0.6** | 0 | 0.1 | yes |
| Winter Skyline | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |
| Winter Window | **0.12** | **1.147** | 0.1 | 0 | 0.2 | 1.5 | true | 0.5 | 0 | 0.1 | yes |

**bg layer** = the pack has `bg.webp` (`npm run bg`): the gaps a tilt opens next to near objects show painted
background, so movement can go further than without it. It is still capped at 0.12 (0.08 to 0.09 for
thin near objects): past that, the painted gaps look smeared at full tilt.

### Effects (only the ones that are on)

| Wallpaper | Static (tilt only) | Animated |
|---|---|---|
| Anime Island | sheen 0.7 · light 0.6 | glow 0.2 · fog 0.6 · dust 0.5 · drift 0.9 · fall 1 · wind 0.9 · petalBurst 1 |
| Anime Rooftop | sheen 0.7 · light 0.6 · flare 0.6 | glow 0.7 · fog 0.4 · stars 0.8 · flicker 0.7 · traffic 0.4 · wind 0.9 · sparks 1 |
| Anime Sakura | sheen 0.7 · light 0.6 · flare 0.8 | glow 0.3 · fog 0.5 · leaves 0.3 · petals 1 · dust 0.5 · drift 0.5 · wind 1 · petalBurst 1 · dayNight 1 |
| Anime Shrine | sheen 0.7 · light 0.6 | glow 0.3 · fog 0.6 · fireflies 1 · dust 0.7 · wind 0.8 · petalBurst 1 · touchGlow 0.7 |
| Anime Station | sheen 0.7 · light 0.6 | glow 0.7 · fog 0.4 · rain 0.9 · flicker 0.8 · trail 0.9 |
| Cybercity Hovercar | sheen 0.7 · light 0.6 | glow 0.7 · fog 0.5 · dust 0.4 · flicker 0.7 · traffic 0.9 · hover 1 · engine 1 · boost 1 · paint 1 |
| Cybercity Overlook | sheen 0.7 · light 0.6 · flare 0.5 | glow 0.7 · fog 0.6 · stars 0.4 · drift 0.3 · flicker 0.7 · traffic 0.9 · mist 0.8 · drone 1 · overcharge 1 |
| Cybercity Skyline | sheen 0.7 · light 0.6 | glow 0.7 · fog 0.5 · stars 0.5 · flicker 0.7 · traffic 0.9 · neonPulse 1 |
| Cybercity Street | sheen 0.7 · light 0.6 | glow 0.7 · fog 0.5 · stars 0.4 · dust 0.4 · flicker 0.8 · traffic 0.7 · overcharge 1 · lantern 1 |
| Cybercity Window | sheen 0.7 · light 0.6 | glow 0.7 · fog 0.5 · stars 0.7 · flicker 0.7 · traffic 0.8 · glass 0.9 · steam 0.75 |
| Nature Arch | sheen 0.7 · light 0.6 | fog 0.2 · stars 1 · dust 0.4 · drift 0.3 · sparks 1 |
| Nature Fox | sheen 0.7 · light 0.6 | fog 0.5 · leaves 1 · dust 0.5 · wind 0.8 · sparks 1 |
| Nature Lotus | sheen 0.7 · light 0.6 | glow 0.2 · fog 0.3 · dust 0.6 |
| Nature Oak | sheen 0.7 · light 0.6 · flare 0.8 | fog 0.5 · fireflies 0.8 · dust 0.5 · drift 0.6 · wind 0.9 · sparks 1 · haze 0.45 |
| Nature Stag | sheen 0.7 · light 0.6 | fog 0.6 · fireflies 1 · dust 0.7 · wind 0.9 · sparks 1 · haze 0.5 |
| Space Astronaut | sheen 0.7 · light 0.7 | glow 0.2 · stars 1 · dust 0.3 · ringFlow 0.8 · ringPulse 1 · meteors 1 |
| Space Blackhole | sheen 0.7 · light 0.6 | glow 0.8 · fog 0.2 · stars 1 · dust 0.3 · drift 0.3 · spin 0.8 · accretion 0.8 · infall 1 · jets 1 · trail 0.8 |
| Space Crystals | sheen 0.7 · light 0.7 · flare 0.8 | glow 0.8 · fog 0.4 · stars 0.5 · dust 0.4 · drift 0.5 · touchGlow 1 · crystalBreath 0.8 · crystalPulse 1 · aurora 1 |
| Space Nebula | sheen 0.7 · light 0.6 | glow 0.5 · fog 0.3 · stars 1 · dust 0.3 · drift 1 · trail 0.9 · nightLights 0.8 · planetGlow 1 · supernova 1 |
| Space Window | sheen 0.7 · light 0.6 | glow 0.6 · stars 1 · dust 0.3 · steam 0.6 · cockpit 0.8 · warp 1 · cityLights 1 |
| Water Droplet | sheen 0.7 · light 0.6 | glow 0.6 · fog 0.4 · sparkle 0.8 · ripple 0.5 · dust 0.4 |
| Water Raindrops | sheen 0.7 · light 0.6 | glow 0.6 · fog 0.4 · sparkle 0.8 · glass 1 · steam 0.7 |
| Water Shoreline | sheen 0.7 · light 0.6 | glow 0.6 · fog 0.4 · surf 0.9 · sparkle 0.8 · stars 1 · ripple 0.9 · dust 0.3 · drift 0.3 · dolphin 1 |
| Water Splash | sheen 0.7 · light 0.6 | glow 0.6 · fog 0.4 · sparkle 0.8 · ripple 0.8 · dust 0.4 |
| Water Wave | sheen 0.7 · light 0.6 | glow 0.6 · fog 0.4 · surf 0.9 · sparkle 0.8 · stars 0.5 · ripple 0.8 · dust 0.3 · bioTrail 1 · moonGlow 1 · waveSurge 1 · dolphin 1 · bloodMoon 1 · starRain 1 |
| Winter Cabin | sheen 0.3 | fog 0.2 · flicker 0.4 · snow 0.7 · smoke 1 · blizzard 1 |
| Winter Clocktower | sheen 0.5 · light 0.6 | fog 0.3 · stars 1 · flicker 0.4 · snow 0.9 · midnight 1 · clock 1 · timeStop 1 |
| Winter Couple | sheen 0.5 · light 0.6 | fog 0.2 · flicker 0.5 · snow 0.7 · midnight 1 · skyLanterns 1 · starHeart 1 · villageLights 1 |
| Winter Santa | none | fog 0.2 · flicker 0.5 · snow 0.9 · smoke 1 · sleigh 1 |
| Winter Skyline | sheen 0.5 · light 0.6 | fog 0.2 · flicker 0.7 · snow 0.6 · fireworks 1 · countdown 1 |
| Winter Window | sheen 0.3 · light 0.6 | fog 0.2 · flicker 0.8 · snow 0.9 · frost 1 · lantern 1 |

### Framing per wallpaper

| Wallpaper | fit | subject `[x0, y0, x1, y1]` |
|---|---|---|
| anime-island | smart | `[0.1, 0.2, 0.94, 0.72]` |
| anime-rooftop | smart | `[0.25, 0.34, 0.73, 0.68]` |
| anime-sakura | smart | `[0.14, 0.25, 0.63, 0.87]` |
| anime-shrine | smart | `[0.15, 0.24, 0.85, 0.63]` |
| anime-station | smart | `[0.2, 0.2, 0.79, 0.85]` |
| cybercity-hovercar | smart | `[0, 0.457, 0.978, 1]` |
| cybercity-overlook | smart | `[0.219, 0.409, 0.483, 0.809]` |
| cybercity-skyline | cover | `[0, 0, 1, 0.839]` |
| cybercity-street | smart | `[0, 0, 0.558, 0.887]` |
| cybercity-window | smart | `[0.134, 0.11, 0.18, 0.309]` |
| nature-arch | smart | `[0.08, 0.22, 0.92, 0.69]` |
| nature-fox | smart | `[0.15, 0.22, 0.75, 0.64]` |
| nature-lotus | smart | `[0.03, 0.27, 0.97, 0.6]` |
| nature-oak | smart | `[0.03, 0.21, 0.97, 0.67]` |
| nature-stag | smart | `[0.17, 0.2, 0.88, 0.75]` |
| space-astronaut | smart | `[0.176, 0.481, 0.654, 0.818]` |
| space-blackhole | smart | `[0.102, 0.655, 0.808, 0.971]` |
| space-crystals | smart | `[0.17, 0.19, 0.86, 0.71]` |
| space-nebula | smart | `[0.458, 0.286, 0.553, 0.348]` |
| space-window | cover | `[0, 0, 1, 0.836]` |
| water-droplet | smart | `[0, 0.191, 0.834, 1]` |
| water-raindrops | cover | `[0, 0, 1, 1]` |
| water-shoreline | smart | `[0, 0.747, 0.398, 0.854]` |
| water-splash | smart | `[0.155, 0.484, 0.85, 0.699]` |
| water-wave | smart | `[0.36, 0.24, 0.88, 0.7]` |
| winter-clocktower | smart | `[0.256, 0.159, 0.756, 0.389]` |
| winter-couple | smart | `[0.25, 0.614, 0.648, 0.73]` |
| winter-santa | cover | `[0, 0.487, 0.761, 0.835]` |
| winter-skyline | smart | `[0, 0.572, 0.473, 0.77]` |
| winter-window | cover | `[0, 0, 1, 0.679]` |

---

## 3. Per wallpaper

### Anime pack

#### Anime Island
`anime-island` · 887 × 1774 · background layer: yes · changed: movement, zoom, sheen, glow, fog, light, dust, drift, fall, fallArea, wind, windArea, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.065`** · **zoom `1.08`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.2`** · **fog `0.6`** · **dust `0.5`** · **drift `0.9`** · **fall `1`** · **fallArea `[0.31, 0.46, 0.46, 0.8]`** · **wind `0.9`** · **windArea `[0.04, 0.19, 0.42, 0.4]`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.1, 0.2, 0.94, 0.72]`** |

#### Anime Rooftop
`anime-rooftop` · 941 × 1672 · background layer: yes · changed: movement, zoom, sheen, glow, stars, light, flicker, traffic, flare, flareAt, wind, windArea, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.12`** · **zoom `1.147`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** · **flare `0.6`** · **flareAt `[0.72, 0.16]`** |
| Animated effects | **glow `0.7`** · fog `0.4` · **stars `0.8`** · **flicker `0.7`** · **traffic `0.4`** · **wind `0.9`** · **windArea `[0.38, 0.35, 0.62, 0.44]`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.25, 0.34, 0.73, 0.68]`** |

#### Anime Sakura
`anime-sakura` · 941 × 1672 · background layer: yes · changed: movement, zoom, sheen, glow, fog, leaves, light, dust, drift, flare, flareAt, wind, windArea, petals, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.09`** · **zoom `1.109`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** · **flare `0.8`** · **flareAt `[0.79, 0.46]`** |
| Animated effects | **glow `0.3`** · **fog `0.5`** · **leaves `0.3`** · **petals `1`** · **dust `0.5`** · **drift `0.5`** · **wind `1`** · **windArea `[0.08, 0.28, 0.5, 0.82]`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.14, 0.25, 0.63, 0.87]`** |

#### Anime Shrine
`anime-shrine` · 941 × 1672 · background layer: yes · changed: movement, zoom, sheen, glow, fog, fireflies, light, dust, wind, windArea, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.085`** · **zoom `1.103`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.3`** · **fog `0.6`** · **fireflies `1`** · **dust `0.7`** · **wind `0.8`** · **windArea `[0, 0, 0.62, 0.24]`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.15, 0.24, 0.85, 0.63]`** |

#### Anime Station
`anime-station` · 941 × 1670 · background layer: yes · changed: movement, zoom, sheen, glow, rain, light, flicker, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.08`** · **zoom `1.097`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.7`** · fog `0.4` · **rain `0.9`** · **flicker `0.8`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.2, 0.2, 0.79, 0.85]`** |

### Cybercity pack

#### Cybercity Hovercar
`cybercity-hovercar` · 941 × 1672 · background layer: yes · changed: zoom, sheen, glow, fog, light, dust, flicker, traffic, hover, carArea, carLights, engine, boost, paint, subject

| Category | Parameters |
|---|---|
| Motion / camera | movement `0.07` · **zoom `1.086`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.7`** · **fog `0.5`** · **dust `0.4`** · **flicker `0.7`** · **traffic `0.9`** · **hover `1`** (carArea `[0.028, 0.446, 0.966, 0.706]`) |
| Touch | **engine `1`** · **boost `1`** · **paint `1`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0, 0.457, 0.978, 1]`** |

#### Cybercity Overlook
`cybercity-overlook` · 941 × 1671 · background layer: yes · changed: movement, zoom, sheen, glow, fog, stars, light, drift, flicker, traffic, flare, flareAt, mist, drone, overcharge, powerArea, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.12`** · **zoom `1.147`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** · **flare `0.5`** · **flareAt `[0.82, 0.073]`** |
| Animated effects | **glow `0.7`** · **fog `0.6`** · **stars `0.4`** · **drift `0.3`** · **flicker `0.7`** · **traffic `0.9`** · **mist `0.8`** (mistArea `[0, 0.4, 1, 1]`) |
| Touch | **drone `1`** · **overcharge `1`** · **powerArea `[0, 0.12, 1, 1]`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.219, 0.409, 0.483, 0.809]`** |

#### Cybercity Skyline
`cybercity-skyline` · 941 × 1672 · background layer: yes · changed: movement, zoom, sheen, glow, fog, stars, light, flicker, traffic, fit, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.09`** · **zoom `1.109`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.7`** · **fog `0.5`** · **stars `0.5`** · **flicker `0.7`** · **traffic `0.9`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · **fit `cover`** · **subject `[0, 0, 1, 0.839]`** |

#### Cybercity Street
`cybercity-street` · 941 × 1672 · background layer: yes · changed: movement, zoom, sheen, glow, fog, stars, light, dust, flicker, traffic, overcharge, powerArea, lantern, lanternArea, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.09`** · **zoom `1.109`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.7`** · **fog `0.5`** · **stars `0.4`** · **dust `0.4`** · **flicker `0.8`** · **traffic `0.7`** |
| Touch | **overcharge `1`** · **powerArea `[0, 0, 1, 1]`** · **lantern `1`** · **lanternArea `[0.17, 0.12, 0.405, 0.405]`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0, 0, 0.558, 0.887]`** |

#### Cybercity Window
`cybercity-window` · 941 × 1672 · background layer: yes · changed: movement, zoom, sheen, glow, fog, stars, light, flicker, traffic, glass, glassArea, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.08`** · **zoom `1.097`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.7`** · **fog `0.5`** · **stars `0.7`** · **flicker `0.7`** · **traffic `0.8`** · **glass `0.9`** · **glassArea `[0.16, 0.04, 0.95, 0.78]`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.134, 0.11, 0.18, 0.309]`** |

### Nature pack

#### Nature Arch
`nature-arch` · 887 × 1774 · background layer: yes · changed: zoom, sheen, glow, fog, stars, light, dust, drift, subject

| Category | Parameters |
|---|---|
| Motion / camera | movement `0.07` · **zoom `1.086`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **fog `0.2`** · **stars `1`** · **dust `0.4`** · **drift `0.3`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.08, 0.22, 0.92, 0.69]`** |

#### Nature Fox
`nature-fox` · 887 × 1774 · background layer: yes · changed: movement, zoom, sheen, glow, fog, leaves, light, dust, wind, windArea, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.12`** · **zoom `1.147`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **fog `0.5`** · **leaves `1`** · **dust `0.5`** · **wind `0.8`** · **windArea `[0, 0, 0.9, 0.28]`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.15, 0.22, 0.75, 0.64]`** |

#### Nature Lotus
`nature-lotus` · 887 × 1774 · background layer: yes · changed: zoom, sheen, glow, fog, light, dust, subject

| Category | Parameters |
|---|---|
| Motion / camera | movement `0.07` · **zoom `1.086`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.2`** · **fog `0.3`** · **dust `0.6`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.03, 0.27, 0.97, 0.6]`** |

#### Nature Oak
`nature-oak` · 887 × 1774 · background layer: yes · changed: zoom, sheen, glow, fog, fireflies, light, dust, drift, flare, flareAt, wind, windArea, subject

| Category | Parameters |
|---|---|
| Motion / camera | movement `0.07` · **zoom `1.086`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** · **flare `0.8`** · **flareAt `[0.61, 0.55]`** |
| Animated effects | **fog `0.5`** · **fireflies `0.8`** · **dust `0.5`** · **drift `0.6`** · **wind `0.9`** · **windArea `[0, 0.2, 0.98, 0.58]`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.03, 0.21, 0.97, 0.67]`** |

#### Nature Stag
`nature-stag` · 887 × 1774 · background layer: yes · changed: movement, zoom, sheen, glow, fog, fireflies, light, dust, wind, windArea, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.12`** · **zoom `1.147`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **fog `0.6`** · **fireflies `1`** · **dust `0.7`** · **wind `0.9`** · **windArea `[0.72, 0.58, 1, 0.82]`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.17, 0.2, 0.88, 0.75]`** |

### Space pack

#### Space Astronaut
`space-astronaut` · 941 × 1672 · background layer: yes · changed: movement, zoom, sheen, glow, fog, stars, light, dust, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.12`** · **zoom `1.147`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.7`** |
| Animated effects | **glow `0.2`** · **stars `1`** · **dust `0.3`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.176, 0.481, 0.654, 0.818]`** |

#### Space Blackhole
`space-blackhole` · 941 × 1671 · background layer: yes · changed: movement, zoom, sheen, glow, fog, stars, light, dust, drift, spin, spinArea, spinAngle, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.085`** · **zoom `1.103`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.8`** · **fog `0.2`** · **stars `1`** · **dust `0.3`** · **drift `0.3`** · **spin `0.8`** · **spinArea `[0.075, 0.275, 0.995, 0.495]`** · **spinAngle `16`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.102, 0.655, 0.808, 0.971]`** |

#### Space Crystals
`space-crystals` · 941 × 1672 · background layer: yes · changed: movement, zoom, sheen, glow, stars, light, dust, drift, flare, flareAt, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.095`** · **zoom `1.115`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.7`** · **flare `0.8`** · **flareAt `[0.39, 0.265]`** |
| Animated effects | **glow `0.8`** · fog `0.4` · **stars `0.5`** · **dust `0.4`** · **drift `0.5`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.17, 0.19, 0.86, 0.71]`** |

#### Space Nebula
`space-nebula` · 941 × 1671 · background layer: yes · changed: movement, zoom, sheen, glow, fog, stars, light, dust, drift, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.12`** · **zoom `1.147`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.5`** · **fog `0.3`** · **stars `1`** · **dust `0.3`** · **drift `1`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.458, 0.286, 0.553, 0.348]`** |

#### Space Window
`space-window` · 941 × 1672 · background layer: yes · changed: movement, zoom, sheen, glow, fog, stars, light, dust, fit, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.09`** · **zoom `1.109`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.6`** · **stars `1`** · **dust `0.3`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · **fit `cover`** · **subject `[0, 0, 1, 0.836]`** |

### Water pack

#### Water Droplet
`water-droplet` · 941 × 1672 · background layer: yes · changed: movement, zoom, sheen, glow, sparkle, light, ripple, dust, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.05`** · **zoom `1.063`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.6`** · fog `0.4` · **sparkle `0.8`** · **ripple `0.5`** · **dust `0.4`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0, 0.191, 0.834, 1]`** |

#### Water Raindrops
`water-raindrops` · 941 × 1672 · background layer: yes · changed: movement, zoom, sheen, glow, sparkle, light, glass, fit

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.12`** · **zoom `1.147`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.6`** · fog `0.4` · **sparkle `0.8`** · **glass `1`** · glassArea `[0, 0, 1, 1]` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · **fit `cover`** · subject `[0, 0, 1, 1]` |

#### Water Shoreline
`water-shoreline` · 941 × 1671 · background layer: yes · changed: movement, zoom, sheen, glow, surf, sparkle, stars, light, ripple, dust, drift, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.12`** · **zoom `1.147`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.6`** · fog `0.4` · **surf `0.9`** · **sparkle `0.8`** · **stars `1`** · **ripple `0.9`** · **dust `0.3`** · **drift `0.3`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0, 0.747, 0.398, 0.854]`** |

#### Water Splash
`water-splash` · 941 × 1671 · background layer: yes · changed: movement, zoom, sheen, glow, sparkle, light, ripple, dust, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.09`** · **zoom `1.109`** · smoothing `0.1` · spring `0` · vertical `0.2` · sensitivity `1.5` · autoSway `true` · focusDepth `0.5` · dof `0` |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.6`** · fog `0.4` · **sparkle `0.8`** · **ripple `0.8`** · **dust `0.4`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · **subject `[0.155, 0.484, 0.85, 0.699]`** |

#### Water Wave
`water-wave` · 941 × 1672 · background layer: yes · changed: movement, zoom, spring, vertical, focusDepth, dof, sheen, glow, surf, sparkle, stars, light, ripple, dust, flareAt, subject

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.11`** · **zoom `1.18`** · smoothing `0.1` · **spring `0.5`** · **vertical `0.45`** · sensitivity `1.5` · autoSway `true` · **focusDepth `0.34`** · **dof `0.7`** |
| Static effects | **sheen `0.7`** · **light `0.6`** |
| Animated effects | **glow `0.6`** · fog `0.4` · **surf `0.9`** · **sparkle `0.8`** · **stars `0.5`** · **ripple `0.8`** · **dust `0.3`** |
| Intro | unlockZoom `0.1` |
| Framing | **focusX `0.58`** · focusY `0.5` · fit `smart` · **subject `[0.36, 0.24, 0.88, 0.7]`** (the wave's tip and the moon: both are touched) |

### Winter pack

Their settings are in the tables of section 2. Areas: `winter-window` frostArea `[0.1, 0.08, 0.9, 0.73]`, snowFront `0.3`; `winter-clocktower` clockArea `[0.347, 0.474, 0.661, 0.629]`; `winter-couple` lakeArea `[0, 0.685, 1, 0.83]`, heartAt `[0.47, 0.29]`, treeAt `[0.7, 0.661]`; chimneys (smokeAt): `winter-santa` `[0.485, 0.503]`, `winter-cabin` `[0.7, 0.497]`.

- **`winter-santa`: don't run `npm run bg -- --force` on it.** Its `bg.webp` is made by hand: Santa hides behind the
  chimney in it (source: `images/layers/winter-santa-bg.png`) and shows only when you tilt. autoSway is off so he isn't
  given away. `light`, `sheen` and `stars` are off: they would shade him like the chimney's edge (`stars` only in apps with the shader from before 24 December 2026).
- **`winter-couple`:** its `image.webp` is the source picture at 1.5 times the size, sharpened (887 × 1774 looked soft on phones).
  `npm run depth -- --force` would put the small one back.
- **`winter-skyline`:** its depth map was made with `npm run depth -- --only winter-skyline --far-lift 0.08`. Without the
  lift the towers are as far as the sky, and fireworks show in front of them.

## 4. Fixed constants (same for every wallpaper, not in config.json)

### Motion (`lib/motion.ts`)
| Constant | Value | What it does |
|---|---|---|
| `TILT_RANGE_DEG` | `8` | Degrees of phone rotation that give full offset at sensitivity 1 (divided by `sensitivity`) |
| `SWAY_X`, `SWAY_Y` | `0.85`, `0.35` | Auto-sway swing, share of full tilt (left/right, up/down) |
| `RECENTER_SECONDS` | `5` | Time constant for drifting back to centre when the phone is held still |
| `GYRO_DEADZONE_DEG_S` | `1` | Gyro readings below this (deg/s) are ignored as noise |
| `GYRO_ACTIVE_DEG_S` | `4` | Rotation faster than this counts as "user is moving" (pauses auto-sway) |
| `IDLE_MS` | `2000` | Input must be still this long before auto-sway starts |
| `SWAY_FADE_MS` | `1500` | Time for auto-sway to fade fully in |
| `UNLOCK_ZOOM_MS` | `900` | Length of the unlock-zoom animation |
| `SPRING_SPEED` | `2` | Spring mode: natural frequency = SPRING_SPEED / the plain easing's time constant (from `smoothing`) |
| `SOFT_KNEE` | `0.85` | Spring mode: the offset follows the spring as-is up to this, then eases towards full tilt without passing it |

### Shader (`public/shaders/parallax.frag`)
| Constant | Value | What it does |
|---|---|---|
| `STEPS` | `12` | Depth layers checked per pixel. More = fewer thin objects skipped at full tilt, fewer = faster (8 is fine on low-end phones) |
| `REFINE` | `5` | Halvings of the layer where the march met the surface. Without them an edge between two layers is drawn two or three times in steps at full tilt |
| `GAP_RAMP` | `0.007` | Gap fill: where a near object uncovers background the photo doesn't have, show the background this far (UV, ≈ 6 px) past the edge's depth ramp instead of stretching the edge |
| `BG_TOP` | `0.92` | Background layer (`bg.webp`, `npm run bg`): a gap shows bg.webp at the background's own depth, up to this far up the edge's depth ramp, then fades to the ramp's own pixels so the object's outline stays crisp |
| `DOF_SHARP`, `DOF_RAMP` | `0.06`, `0.6` | Depth of field: sharp within DOF_SHARP of focusDepth, then the blur grows in a straight line to full over DOF_RAMP |
| `DOF_RADIUS` | `0.007` | Blur radius at full blur, in UV across the image (≈ 7 px on a 1024 px wide image) |
| `DOF_BIAS` | `3.0` | Mip bias at full blur (× sqrt of the blur amount): blends the 9 reads into one soft disc |
| `UNLOCK_DEPTH` | `1.0` | Unlock zoom in depth: near things start up to UNLOCK_DEPTH × unlockZoom × (1 − focusDepth) larger than the focus depth, far ones as much smaller, settling with the zoom |
| `LIGHT_STEP` | `0.01` | Tilt light: the depth slope is measured this far (UV, ≈ 10 px) each way, wide enough that the 8-bit depth steps don't show as grain |
| `LIGHT_RELIEF` | `0.35` | Tilt light: how much the slope turns a surface (more = deeper relief) |
| `LIGHT_MAX_SLOPE` | `4.0` | Tilt light: steeper than this (or bending sharply) is an outline, not a surface, and is left unlit |
| `SPIN_SPEED`, `SPIN_CYCLE`, `SPIN_INNER` | `0.1`, `1.0`, `0.7` | Disk spin: rad/s at the edge at spin 1 (faster inside, as 1 / r^1.5 down to SPIN_INNER of the radius), and the cross-fade cycle (s): short, so the two reads stay close |
| `FALL_SPEED`, `FALL_CYCLE` | `0.07`, `0.8` | Waterfall: UV/s at fall 1, and the cross-fade cycle (s) |
| `GLASS_DEPTH`, `GLASS_LENS` | `0.95`, `2.2` | Rain on glass: the pane's depth (moves like near objects), and how far a drop's lens reaches, in drop radii |
| `FLARE_SWING` | `0.08` | Lens flare: how far (UV) the ghosts' line swings against the tilt |
| `WIND_AMP` | `0.007` | Wind: the most a point in `windArea` moves at full strength, in UV across the image (≈ 6 px) |

### Depth generator (`scripts/depth/generate.mjs`, `npm run depth`)
| Option | Default | What it does |
|---|---|---|
| `--dilate` | `3` | Grows near objects' edges by N px (0 = off) |
| `--blur` | `1` | Depth smoothing after that, Gaussian sigma in px (0 = off) |
| `--far-lift` | `0` | Pushes a far skyline this much (0–0.3) nearer than the sky, when the model sees both as equally far |
| `--only` | — | Only images whose name contains this text, e.g. `--only street` |
| `--reset-config` | off | Overwrite existing config.json files with the defaults |
| Model | `onnx-community/depth-anything-v2-small` | Depth estimation model |

### Background layer (`scripts/depth/background.mjs`, `npm run bg`)
| Setting | Value | What it does |
|---|---|---|
| `BG_MOVEMENT` | `0.16` | The largest movement the painted area covers (`BG_MAX_MOVEMENT` in `lib/stretch.ts`) |
| `REACH_X`, `REACH_Y` | `0.24`, `0.114` | How far behind an edge it paints per unit of depth step, as a share of the image width / height (room for spring overshoot, `vertical` and the unlock zoom) |
| `MIN_STEP` | `0.04` | Smaller depth steps are slopes, not edges, and aren't painted |
| `GROW` | `4` | px (at 512 px wide) added around the painted area, so soft outlines and loose hair go too |
| `HOLE_REACH` | `4` | Holes the painted area encloses (the middle of a wide object) are painted too, so LaMa doesn't copy the object outwards: each pixel that's near at this many times the reach… |
| `HOLE_RING`, `HOLE_STEP` | `12`, `0.1` | …and every hole that's within 0.1 as near as the inner 12 px of the painted ring around it (a planet's middle). Far holes (sky through an arch, a city through a window) stay |
| Model | `Carve/LaMa-ONNX` (Apache-2.0) | LaMa inpainting at 512 px tiles on the CPU; `bg.webp` is 720 px wide |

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
| `vertical` | `0.2` | 0 – 1 | Share of movement used for up/down tilt. 0 = left/right only |
| `autoSway` | `true` | true / false | Slow automatic figure-of-eight motion when there has been no input for a while |
| `sensitivity` | `1.5` | 0.5 – 3 | How little you tilt for the full effect: full at 8° / sensitivity (1.5 ≈ 5.3°). Stronger feel, same pixel shift, so nothing more breaks |

### Static effect (runs only when you tilt)
| Parameter | Default | Range | What it does |
|---|---|---|---|
| `sheen` | `0.5` | 0 – 1 | Light sweep over near objects that follows the tilt |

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

### Intro animation
| Parameter | Default | Range | What it does |
|---|---|---|---|
| `unlockZoom` | `0.1` | 0 – ~0.3 | Extra zoom the wallpaper settles from when it appears (unlock / wallpaper change). 0 = off |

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
> Keep the stretched share at or under 2% (`lib/stretch.ts`): `npm run check:safe` gives each wallpaper's safe movement,
> `--tune` applies it, and the preview's *Stress test* shows the stretched pixels in red.

> **Edge rule:** `movement × 0.5` must be ≤ `(1 − 1/zoom) / 2`, otherwise the edge pixels get stretched into view.
> If you raise `movement`, raise `zoom` too. (`edgeCheck()` in `lib/motion.ts`)

---

## 2. Quick comparison (all wallpapers)

| Wallpaper | movement | zoom | smoothing | vertical | sensitivity | autoSway | sheen | glow | fog | rain | surf | sparkle | leaves | fireflies | stars | unlockZoom |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| *Default* | 0.07 | 1.09 | 0.1 | 0.2 | 1.5 | true | 0.5 | 0.4 | 0.4 | 0 | 0 | 0 | 0 | 0 | 0 | 0.1 |
| Cybercity Hovercar | 0.07 | **1.086** | 0.1 | 0.2 | 1.5 | true | 0.5 | 0.4 | 0.4 | 0 | 0 | 0 | 0 | 0 | 0 | 0.1 |
| Cybercity Overlook | 0.07 | **1.086** | 0.1 | 0.2 | 1.5 | true | 0.5 | 0.4 | 0.4 | 0 | 0 | 0 | 0 | 0 | 0 | 0.1 |
| Cybercity Skyline | **0.045** | **1.058** | 0.1 | 0.2 | 1.5 | true | 0.5 | 0.4 | 0.4 | 0 | 0 | 0 | 0 | 0 | 0 | 0.1 |
| Cybercity Street | **0.045** | **1.058** | 0.1 | 0.2 | 1.5 | true | 0.5 | 0.4 | 0.4 | 0 | 0 | 0 | 0 | 0 | 0 | 0.1 |
| Cybercity Window | **0.04** | **1.052** | 0.1 | 0.2 | 1.5 | true | 0.5 | 0.4 | 0.4 | 0 | 0 | 0 | 0 | 0 | 0 | 0.1 |
| Nature Arch | 0.07 | **1.086** | 0.1 | 0.2 | 1.5 | true | 0.5 | **0** | **0.15** | 0 | 0 | 0 | 0 | 0 | **1** | 0.1 |
| Nature Fox | **0.095** | **1.115** | 0.1 | 0.2 | 1.5 | true | 0.5 | **0** | 0.4 | 0 | 0 | 0 | **0.8** | 0 | 0 | 0.1 |
| Nature Lotus | 0.07 | **1.086** | 0.1 | 0.2 | 1.5 | true | 0.5 | **0** | **0.2** | 0 | 0 | 0 | 0 | 0 | 0 | 0.1 |
| Nature Oak | 0.07 | **1.086** | 0.1 | 0.2 | 1.5 | true | 0.5 | **0** | 0.4 | 0 | 0 | 0 | 0 | **0.5** | 0 | 0.1 |
| Nature Stag | **0.085** | **1.103** | 0.1 | 0.2 | 1.5 | true | 0.5 | **0** | 0.4 | 0 | 0 | 0 | 0 | **1** | 0 | 0.1 |
| Water Droplet | **0.05** | **1.063** | 0.1 | 0.2 | 1.5 | true | 0.5 | 0.4 | 0.4 | 0 | 0 | **0.5** | 0 | 0 | 0 | 0.1 |
| Water Raindrops | **0.12** | **1.147** | 0.1 | 0.2 | 1.5 | true | 0.5 | 0.4 | 0.4 | 0 | 0 | **0.5** | 0 | 0 | 0 | 0.1 |
| Water Shoreline | **0.12** | **1.147** | 0.1 | 0.2 | 1.5 | true | 0.5 | 0.4 | 0.4 | 0 | **0.6** | **0.5** | 0 | 0 | 0 | 0.1 |
| Water Splash | **0.09** | **1.109** | 0.1 | 0.2 | 1.5 | true | 0.5 | 0.4 | 0.4 | 0 | 0 | **0.4** | 0 | 0 | 0 | 0.1 |
| Water Wave | **0.12** | **1.147** | 0.1 | 0.2 | 1.5 | true | 0.5 | 0.4 | 0.4 | 0 | **0.6** | **0.5** | 0 | 0 | 0 | 0.1 |


### Framing per wallpaper

| Wallpaper | fit | subject `[x0, y0, x1, y1]` |
|---|---|---|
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
| water-droplet | smart | `[0, 0.191, 0.834, 1]` |
| water-raindrops | cover | `[0, 0, 1, 1]` |
| water-shoreline | smart | `[0, 0.747, 0.398, 0.854]` |
| water-splash | smart | `[0.155, 0.484, 0.85, 0.699]` |
| water-wave | smart | `[0, 0.098, 0.398, 0.821]` |

---

## 3. Per wallpaper

### Cybercity pack

#### Cybercity Hovercar
`cybercity-hovercar` · 941 × 1672 · changed: zoom

| Category | Parameters |
|---|---|
| Motion / camera | movement `0.07` · **zoom `1.086`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | glow `0.4` · fog `0.4` · rain `0` · surf `0` · sparkle `0` · leaves `0` · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0, 0.457, 0.978, 1]` |

#### Cybercity Overlook
`cybercity-overlook` · 941 × 1671 · changed: zoom

| Category | Parameters |
|---|---|
| Motion / camera | movement `0.07` · **zoom `1.086`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | glow `0.4` · fog `0.4` · rain `0` · surf `0` · sparkle `0` · leaves `0` · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0.219, 0.409, 0.483, 0.809]` |

#### Cybercity Skyline
`cybercity-skyline` · 941 × 1672 · changed: movement, zoom

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.045`** · **zoom `1.058`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | glow `0.4` · fog `0.4` · rain `0` · surf `0` · sparkle `0` · leaves `0` · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · **fit `cover`** · subject `[0, 0, 1, 0.839]` |

#### Cybercity Street
`cybercity-street` · 941 × 1672 · changed: movement, zoom

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.045`** · **zoom `1.058`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | glow `0.4` · fog `0.4` · rain `0` · surf `0` · sparkle `0` · leaves `0` · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0, 0, 0.558, 0.887]` |

#### Cybercity Window
`cybercity-window` · 941 × 1672 · changed: movement, zoom

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.04`** · **zoom `1.052`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | glow `0.4` · fog `0.4` · rain `0` · surf `0` · sparkle `0` · leaves `0` · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0.134, 0.11, 0.18, 0.309]` |

### Nature pack

#### Nature Arch
`nature-arch` · 887 × 1774 · changed: zoom, glow, fog, stars

| Category | Parameters |
|---|---|
| Motion / camera | movement `0.07` · **zoom `1.086`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | **glow `0`** · **fog `0.15`** · rain `0` · surf `0` · sparkle `0` · leaves `0` · fireflies `0` · **stars `1`** |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0.08, 0.22, 0.92, 0.69]` |

#### Nature Fox
`nature-fox` · 887 × 1774 · changed: movement, zoom, glow, leaves

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.095`** · **zoom `1.115`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | **glow `0`** · fog `0.4` · rain `0` · surf `0` · sparkle `0` · **leaves `0.8`** · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0.15, 0.22, 0.75, 0.64]` |

#### Nature Lotus
`nature-lotus` · 887 × 1774 · changed: zoom, glow, fog

| Category | Parameters |
|---|---|
| Motion / camera | movement `0.07` · **zoom `1.086`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | **glow `0`** · **fog `0.2`** · rain `0` · surf `0` · sparkle `0` · leaves `0` · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0.03, 0.27, 0.97, 0.6]` |

#### Nature Oak
`nature-oak` · 887 × 1774 · changed: zoom, glow, fireflies

| Category | Parameters |
|---|---|
| Motion / camera | movement `0.07` · **zoom `1.086`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | **glow `0`** · fog `0.4` · rain `0` · surf `0` · sparkle `0` · leaves `0` · **fireflies `0.5`** · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0.03, 0.21, 0.97, 0.67]` |

#### Nature Stag
`nature-stag` · 887 × 1774 · changed: movement, zoom, glow, fireflies

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.085`** · **zoom `1.103`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | **glow `0`** · fog `0.4` · rain `0` · surf `0` · sparkle `0` · leaves `0` · **fireflies `1`** · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0.17, 0.2, 0.88, 0.75]` |

### Water pack

#### Water Droplet
`water-droplet` · 941 × 1672 · changed: movement, zoom, sparkle

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.05`** · **zoom `1.063`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | glow `0.4` · fog `0.4` · rain `0` · surf `0` · **sparkle `0.5`** · leaves `0` · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0, 0.191, 0.834, 1]` |

#### Water Raindrops
`water-raindrops` · 941 × 1672 · changed: movement, zoom, sparkle

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.12`** · **zoom `1.147`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | glow `0.4` · fog `0.4` · rain `0` · surf `0` · **sparkle `0.5`** · leaves `0` · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · **fit `cover`** · subject `[0, 0, 1, 1]` |

#### Water Shoreline
`water-shoreline` · 941 × 1671 · changed: movement, zoom, surf, sparkle

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.12`** · **zoom `1.147`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | glow `0.4` · fog `0.4` · rain `0` · **surf `0.6`** · **sparkle `0.5`** · leaves `0` · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0, 0.747, 0.398, 0.854]` |

#### Water Splash
`water-splash` · 941 × 1671 · changed: movement, zoom, sparkle

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.09`** · **zoom `1.109`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | glow `0.4` · fog `0.4` · rain `0` · surf `0` · **sparkle `0.4`** · leaves `0` · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0.155, 0.484, 0.85, 0.699]` |

#### Water Wave
`water-wave` · 941 × 1672 · changed: movement, zoom, surf, sparkle

| Category | Parameters |
|---|---|
| Motion / camera | **movement `0.12`** · **zoom `1.147`** · smoothing `0.1` · vertical `0.2` · sensitivity `1.5` · autoSway `true` |
| Static effect | sheen `0.5` |
| Animated effects | glow `0.4` · fog `0.4` · rain `0` · **surf `0.6`** · **sparkle `0.5`** · leaves `0` · fireflies `0` · stars `0` |
| Intro | unlockZoom `0.1` |
| Framing | focusX `0.5` · focusY `0.5` · fit `smart` · subject `[0, 0.098, 0.398, 0.821]` |

---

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

### Shader (`public/shaders/parallax.frag`)
| Constant | Value | What it does |
|---|---|---|
| `FOCUS` | `0.5` | Depth that stays still; nearer moves one way, farther the other |
| `STEPS` | `12` | Depth layers checked per pixel. More = cleaner edges, fewer = faster (8 is fine on low-end phones) |

### Depth generator (`scripts/depth/generate.mjs`, `npm run depth`)
| Option | Default | What it does |
|---|---|---|
| `--dilate` | `3` | Grows near objects' edges by N px (0 = off) |
| `--blur` | `1` | Depth smoothing after that, Gaussian sigma in px (0 = off) |
| `--only` | — | Only images whose name contains this text, e.g. `--only street` |
| `--reset-config` | off | Overwrite existing config.json files with the defaults |
| Model | `onnx-community/depth-anything-v2-small` | Depth estimation model |

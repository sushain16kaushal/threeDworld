// Depth parallax fragment shader. GLSL ES 1.00: works as-is in WebGL and OpenGL ES 2.0/3.0.
//
// The web preview (three.js) and the Android live wallpaper both run this file.
// Keep the two in sync so the wallpaper looks the same in both.
//
// Inputs:
//   uImage      the wallpaper (image.webp). With mipmaps where the GPU allows it (ES 3.0:
//               GL_LINEAR_MIPMAP_LINEAR + glGenerateMipmap, like the web): uDof uses them for a
//               smoother blur. Without mipmaps the blur still works, a little grainier.
//   uDepth      its depth map (depth.png): white = near, black = far
//   uBlur       a tiny copy of the image for the smart-fit fill: halve image.webp (with filtering)
//               until it's at most 32 px wide. GL_LINEAR + GL_CLAMP_TO_EDGE, no mipmaps.
//   uBg         the background layer (bg.webp, made by `npm run bg`; optional): the image with the
//               edges of near objects painted over by what's behind them. A tilt's gaps show it
//               instead of stretched pixels. GL_LINEAR + GL_CLAMP_TO_EDGE, mipmaps like uImage
//               where the GPU allows it. A pack without bg.webp: bind any texture (the image)
//               and set uHasBg to 0.0.
//   uHasBg      1.0 when the pack has bg.webp, else 0.0 (gaps then stretch the background, as before)
//   uOffset     smoothed tilt, each axis in -1..1 (0,0 = phone/mouse at rest).
//               +x = viewer moves right, +y = viewer moves up. config "vertical" is already applied.
//   uMovement   config.json "movement": how far the nearest/farthest pixels shift, in UV units
//   uFocusDepth config.json "focusDepth" (default 0.5): the depth that stays still, 0 = far, 1 = near.
//               Must be set: left at 0, the far sky would stay still and near objects move twice as far.
//   uDof        config.json "dof": depth of field, blur away from uFocusDepth, 0 = off
//   uZoom       config.json "zoom"
//   uUnlock     unlock-zoom animation factor, >= 1: 1 + unlockZoom * (1 - t)^3, t = 0..1 over 0.9 s.
//               Also gives the zoom depth: near things start a little larger than far ones (UNLOCK_DEPTH).
//   uCover      aspect fix so the image covers the screen without stretching (see below)
//   uFocus      config.json (focusX, 1.0 - focusY): the image point the crop is centred on,
//               in texture UV ((0,0) = bottom-left). (0.5, 0.5) = centre.
//   uFit        config.json "fit": 1.0 = "smart" (never cut the subject), 0.0 = "cover"
//   uSubject    config.json "subject" [x0, y0, x1, y1] (0..1, top-left origin) in texture UV:
//               vec4(x0, 1.0 - y1, x1, 1.0 - y0). The part of the image that must stay on screen.
//   uTime       seconds, wrapped (e.g. time % 1000.0) to keep float precision
//   uSheen      config.json "sheen":     light sweep on near objects that follows the tilt, 0 = off
//   uGlow       config.json "glow":      neon lights pulse, 0 = off
//   uFog        config.json "fog":       drifting haze in the far distance, 0 = off
//   uRain       config.json "rain":      rain streaks, hidden behind near objects, 0 = off
//   uSurf       config.json "surf":      bands of light rolling in over glowing water, far to near, 0 = off
//   uSparkle    config.json "sparkle":   twinkling glints drifting on glowing water, 0 = off
//   uLeaves     config.json "leaves":    autumn leaves tumbling down at three depths, hidden behind near objects, 0 = off
//   uFireflies  config.json "fireflies": glowing dots that wander and blink, brighter in shadow, 0 = off
//   uStars      config.json "stars":     stars in the dark far sky twinkle, plus a shooting star every 8 s, 0 = off
//               (leaves, fireflies and stars run only when above 0: the uniform branches skip the work)
//   Newer effects, each 0 = off and skipped entirely (uniform branch) at 0:
//   uLight      config.json "light":     surfaces catch a light that swings with the tilt (shading from the
//               depth map), and a highlight slides over shiny ones. Changes with the tilt only, not with time.
//   uRipple     config.json "ripple":    water ripples, and bright reflections on it glitter
//   uDust       config.json "dust":      soft out-of-focus specks floating just in front of the scene
//   uDrift      config.json "drift":     the far sky (clouds, nebulae) slowly billows
//   uSpin       config.json "spin":      a disk (a black hole's) turns, the inner part faster
//   uSpinArea   config.json "spinArea" [x0, y0, x1, y1]: the disk as drawn before spinAngle turns it
//               (0..1, top-left origin), as centre and radii in texture UV:
//               vec4((x0 + x1) / 2.0, 1.0 - (y0 + y1) / 2.0, (x1 - x0) / 2.0, (y1 - y0) / 2.0)
//   uSpinAngle  config.json "spinAngle" (degrees, + = clockwise on screen) as radians in texture UV
//               (v up, so counter-clockwise is +): -spinAngle * PI / 180.0
//   uFall       config.json "fall":      water inside uFallArea falls (a waterfall)
//   uFallArea   config.json "fallArea" [x0, y0, x1, y1] in texture UV: vec4(x0, 1.0 - y1, x1, 1.0 - y0)
//   uFlicker    config.json "flicker":   neon signs now and then glitch, warm lamps flicker like flames
//   uTraffic    config.json "traffic":   lights of flying cars crossing the far city, behind buildings
//   uFlare      config.json "flare":     lens flare from the light at uFlareAt, swinging against the tilt.
//               Changes with the tilt only, not with time.
//   uFlareAt    config.json "flareAt" [x, y] (the sun or moon in the picture) in texture UV: vec2(x, 1.0 - y)
//   uGlass      config.json "glass":     raindrops run down a pane over uGlassArea and bend the view behind
//   uGlassArea  config.json "glassArea" [x0, y0, x1, y1] in texture UV: vec4(x0, 1.0 - y1, x1, 1.0 - y0)
//   uWind       config.json "wind":      hair, cloth, grass and leaves inside uWindArea sway in the wind
//   uWindArea   config.json "windArea" [x0, y0, x1, y1] in texture UV: vec4(x0, 1.0 - y1, x1, 1.0 - y0)
//   uPetals     config.json "petals":    cherry blossom petals drift down at three depths, hidden behind near objects
//   uSnow       config.json "snow":      snow at six depths, hidden behind near objects, 0 = off
//   uSnowFront  config.json "snowFront": depth of the nearest flakes (1 = in front of everything)
//   uFrost      config.json "frost":     frost on the glass over uFrostArea, wiped off by uWipe
//   uFrostArea  config.json "frostArea" [x0, y0, x1, y1] in texture UV: vec4(x0, 1.0 - y1, x1, 1.0 - y0)
//   uWipe       the wiped part of the frost: 64 x 128, one channel (red; GL_LUMINANCE is fine), 1 = clear,
//               first row = bottom of the image. GL_LINEAR + GL_CLAMP_TO_EDGE. From lib/interact.ts.
//   uFireworks  config.json "fireworks", or "midnight" just after midnight (fireworksNow in lib/interact.ts)
//   uBursts     fireworks set off by touches (lib/interact.ts): vec4(x, y in texture UV, age, size).
//               size 0 = unused. age < 0 = still held, -age = how charged. What they look like is up to the
//               pack's effect: fireworks, or one of the touch channels' below.
//   uClock      config.json "clock":     clock hands on the face in uClockArea, 0 = off
//   uClockArea  config.json "clockArea" [x0, y0, x1, y1], as centre and radii like uSpinArea
//   uClockHands hour, minute and second hand in turns, clockwise from 12 (clockHands in lib/interact.ts)
//   uMist       config.json "mist":      mist rolling over the city in uMistArea, behind near objects,
//               cleared by uWipe, 0 = off
//   uMistArea   config.json "mistArea" [x0, y0, x1, y1] in texture UV: vec4(x0, 1.0 - y1, x1, 1.0 - y0)
//   uDrone      a drone called by a tap (lib/interact.ts): vec4(x, y in texture UV, its searchlight 0..1,
//               0 = no drone, else 1 + how far it banks in radians)
//   uPower      the city's power (lib/interact.ts): vec2(overcharge 0..1 while held,
//               outage: 1 = just blacked out, falling to 0 = all lights back). (0, 0) = normal.
//   uPowerArea  config.json "powerArea" [x0, y0, x1, y1] in texture UV, like uMistArea: what uPower lights
//   uLantern    the lantern in uLanternArea (lib/interact.ts): vec2(config.json "lantern", how far out it is:
//               0 = burning, 1 = out, below 0 = flaring up as it catches). (0, 0) = no lantern.
//   uLanternArea config.json "lanternArea" [x0, y0, x1, y1], as centre and radii like uSpinArea
//   uRings      ripples on the wet ground (lib/interact.ts): vec4(x, y in texture UV, age, strength).
//               strength 0 = unused.
//   uPuddleArea config.json "puddleArea" [x0, y0, x1, y1] in texture UV, like uMistArea. Its top is the horizon.
//   uHover      config.json "hover": the vehicle in uCarArea is a layer of its own that floats over bg.webp
//               (needs uHasBg), 0 = off. The next five are read only when it's above 0; all but the area
//               come from lib/interact.ts:
//               While it's on, the picture always covers the screen (uFit is ignored) and the car is drawn
//               smaller where the screen is too narrow for it (carFit).
//   uCarArea    config.json "carArea" [x0, y0, x1, y1], as centre and radii like uSpinArea
//   uCar        its pose: vec4(shift x, y in texture UV, roll in radians, growth: 0 = as pictured)
//   uDrive      vec4(engine: -1 = asleep, 0 = as pictured, 1 = full; headlights, the same;
//               boost charge 0..1 while held; boost: 1 = just let go, falling to 0)
//   uPaint      vec4(colour before, colour now (0 = as pictured, 1..4 = carTint), how far the new one has
//               spread 0..1, 1 = from the left, -1 = from the right)
//   uCarLights  config.json "carLights" [x, y, ...] in texture UV (x, 1.0 - y): three thrusters, two headlights
//
// Touch channels: the next effects need no code of their own in the app. It feeds three general inputs
// (uWipe, uBursts, uTouch), and /api/shader ("interactive") says which config keys use which.
//   uTouch      the finger: vec4(x, y in texture UV on the layer at uTouchDepth, presence: eases to 1 while it's
//               down and back to 0 after, seconds since it came down). z = 0: no touch. From lib/interact.ts.
//   uTouchVel   how fast it moves, smoothed, in UV per second
//   uTouchDepth, uBurstDepth, uWipeDepth   config.json: the depth of the layer each input lands on
//   uBurstRiseSec, uBurstLifeSec           config.json: a burst goes off at age uBurstRiseSec, for uBurstLifeSec.
//               (Fireworks and frost have their own fixed numbers: packs with those keep the defaults.)
//   uTapRipple  config.json "tapRipple":  uBursts as rings on water that bend the picture
//   uTapRippleFlat config.json "tapRippleFlat": 0 = round rings, 1 = flat, like water seen from low down (not on the sky then)
//   uPetalBurst config.json "petalBurst": uBursts as puffs of cherry blossom petals
//   uNeonPulse  config.json "neonPulse":  uBursts as rings that light up the neon they pass
//   uSparks     config.json "sparks":     uBursts as warm glowing sparks
//   uGravity    config.json "gravity":    uBursts as waves of bent light with a twinkle, behind near objects
//   uSteam      config.json "steam":      steamed-up glass over uSteamArea, wiped clear by uWipe. With wipeDepth 1
//               it covers everything, else near objects stay in front of it.
//   uHaze       config.json "haze":       drifting haze in uHazeArea in the scene's own light, parted by uWipe
//   uSteamArea, uHazeArea   config.json [x0, y0, x1, y1] in texture UV, like uMistArea
//   uTrail      config.json "trail":      uWipe as a trail of glowing stardust
//   uTouchGlow  config.json "touchGlow":  a light at uTouch that shines on the surfaces around it
//   uWake       config.json "wake":       water dragged along and rippling around uTouch
//   uTimeStop   config.json "timeStop":   the snow hangs still while a finger is down (uTouch), or a while after a tap (uBursts)
//   uSkyLanterns, uStarHeart, uVillageLights   config.json, same names (uBursts): a tap sends a paper lantern up from the
//               village at the lake (uLakeArea); holding joins stars into a heart at uHeartAt; a tap on the tree at uTreeAt
//               lights the village house by house
//   uCountdown  config.json "countdown":  holding (uBursts) fills the lights in uPowerArea from the bottom, then fireworks
//   uBlizzard   config.json "blizzard":   a drag (uWipe) whips up a storm that dies down to a starry sky above uHorizon
//   uSleigh     config.json "sleigh":     a tap on the moon at uFlareAt (uBursts): a sleigh flies past it
//   uSmoke      config.json "smoke":      smoke from a chimney at uSmokeAt, more of it after a tap there (uBursts)
//   uBioTrail   config.json "bioTrail":   uWipe as glowing plankton in the water a finger stirs up
//   uMoonGlow   config.json "moonGlow":   a tap on the moon at uFlareAt (uBursts): it flares up, its light runs down
//               the water, and the wave around uCurlAt lights up from its foot to its tip
//   uWaveSurge  config.json "waveSurge":  holding (uBursts) fills that wave with light; let go, glowing spray flies off uCrestAt
//   uDolphin    config.json "dolphin":    a tap on the water (uBursts): a dolphin leaps out of it, somewhere in uLakeArea. Needs uHorizon
//   uBloodMoon  config.json "bloodMoon":  holding the moon at uFlareAt (uBursts) turns it, and then the whole scene, red
//   uStarRain   config.json "starRain":   a swipe over the sky (uBursts, its direction from uWipe): stars fall that way
//               and light up the water where they land. Needs uHorizon
//   uAccretion  config.json "accretion":  the disk in uSpinArea breathes, hot clumps go round in it
//   uInfall     config.json "infall":     a tap (uBursts) drops an asteroid that spirals into the hole in uHoleArea
//   uJets       config.json "jets":       holding (uBursts) makes that hole pull the sky in; let go, jets shoot out of its poles
//   uHoleArea   config.json "holeArea" [x0, y0, x1, y1]: the black disc, as centre and radii like uSpinArea
//   uCockpit    config.json "cockpit":    a spaceship's screens at work, a radar in uRadarArea, lightning at uStormAt
//   uWarp       config.json "warp":       holding the console (uPowerArea) or a tap on it (uBursts): a jump through space
//   uCityLights config.json "cityLights": a tap on the planet in uGlobeArea (uBursts): night falls from uHomeAt, its cities light up
//   uGlobeArea, uRadarArea  config.json [x0, y0, x1, y1], as centre and radii like uSpinArea
//   uHomeAt, uStormAt       config.json [x, y] in texture UV (x, 1.0 - y)
//   uNightLights, uPlanetGlow, uSupernova   config.json, same names: twinkling cities on the planet below uHorizon; a tap on a planet
//               (uPlanetBig, uPlanetMid, uPlanetSmall) lights up its air; a tap or a hold on the sky makes a star explode
//   uCrystalBreath, uCrystalPulse, uAurora   config.json, same names: crystals glow by themselves; a tap sends light from one to the
//               next; after a hold, a beam from uCrystalAt opens an aurora above uHorizon
//   uRingFlow, uRingPulse, uMeteors   config.json, same names: the rings of the planet in uGlobeArea go round (uSpinArea and uSpinAngle
//               = their inner edge, uRingSize = the outer one, times that); a tap lights them up; meteors above uHorizon, seen in uVisorAt
//   uPlanetBig, uPlanetMid, uPlanetSmall   config.json [x0, y0, x1, y1], as centre and radii like uSpinArea
//   uCrystalAt, uVisorAt    config.json [x, y] in texture UV (x, 1.0 - y)
//   uWipeRefreezeSec        config.json: how long a stroke in uWipe takes to fade. Tells a drag from a hold (dragged)
//   uCurlAt, uCrestAt   config.json [x, y] in texture UV (x, 1.0 - y): the middle of the wave's hollow, and the tip of its lip
//   uDayNight   config.json "dayNight":   a swipe turns a sunset picture into day or night. Its sun is at uFlareAt
//   uHorizon    config.json "horizon":    where the sky ends, from the top (0..1)
//   uTimeOfDay  -1 = day, 0 = the picture as it is, 1 = night (lib/interact.ts). Never set: 0, no effect
//   uStress    preview only, 0.0 on Android: 1.0 tints stretched pixels red (see stretchMask in lib/stretch.ts)
//
// uCover, computed on the CPU once per resize:
//   screenAspect = width / height, imageAspect = imageWidth / imageHeight
//   screen wider than image:  uCover = vec2(1.0, imageAspect / screenAspect)
//   otherwise:                uCover = vec2(screenAspect / imageAspect, 1.0)
//
// Framing: on a screen with a different aspect than the image (most phones are ~20:9, the
// images 9:16), "cover" crops the sides. uFocus slides the visible window towards the subject,
// but never so far that the parallax shift (uMovement * max(uFocusDepth, 1 - uFocusDepth), which
// is uMovement / 2 at the default focus depth) could pull pixels from past the image edge.
// "Smart" fit (uFit = 1) also guarantees that uSubject stays on screen, even at full tilt:
// when it doesn't fit, the view zooms out just enough, and the screen area past the image
// edges is filled with a blurred, darkened mirror of the image. When the subject fits,
// it looks exactly like cover.
// cropWindow() in lib/crop.ts is the same maths on the CPU, for UI and tests.

// highp where available: with mediump, UVs on a ~1700px texture can snap to 1-2px steps on some phones.
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uImage;
uniform sampler2D uDepth;
uniform sampler2D uBlur;
uniform sampler2D uBg;
uniform float uHasBg;
uniform vec2 uOffset;
uniform float uMovement;
uniform float uFocusDepth;
uniform float uDof;
uniform float uZoom;
uniform float uUnlock;
uniform vec2 uCover;
uniform vec2 uFocus;
uniform float uFit;
uniform vec4 uSubject;
uniform float uTime;
uniform float uSheen;
uniform float uGlow;
uniform float uFog;
uniform float uRain;
uniform float uSurf;
uniform float uSparkle;
uniform float uLeaves;
uniform float uFireflies;
uniform float uStars;
uniform float uLight;
uniform float uRipple;
uniform float uDust;
uniform float uDrift;
uniform float uSpin;
uniform vec4 uSpinArea;
uniform float uSpinAngle;
uniform float uFall;
uniform vec4 uFallArea;
uniform float uFlicker;
uniform float uTraffic;
uniform float uFlare;
uniform vec2 uFlareAt;
uniform float uGlass;
uniform vec4 uGlassArea;
uniform float uWind;
uniform vec4 uWindArea;
uniform float uPetals;
uniform float uSnow;
uniform float uSnowFront;
uniform float uFrost;
uniform vec4 uFrostArea;
uniform sampler2D uWipe;
uniform float uFireworks;
uniform vec4 uBursts[4];
uniform float uClock;
uniform vec4 uClockArea;
uniform vec3 uClockHands;
uniform float uMist;
uniform vec4 uMistArea;
uniform vec4 uDrone;
uniform vec2 uPower;
uniform vec4 uPowerArea;
uniform vec2 uLantern;
uniform vec4 uLanternArea;
uniform vec4 uRings[6];
uniform vec4 uPuddleArea;
uniform float uHover;
uniform vec4 uCarArea;
uniform vec4 uCar;
uniform vec4 uDrive;
uniform vec4 uPaint;
uniform vec2 uCarLights[5];
uniform vec4 uTouch;
uniform vec2 uTouchVel;
uniform float uTouchDepth;
uniform float uBurstDepth;
uniform float uBurstRiseSec;
uniform float uBurstLifeSec;
uniform float uWipeDepth;
uniform float uTapRipple;
uniform float uTapRippleFlat;
uniform float uPetalBurst;
uniform float uNeonPulse;
uniform float uSparks;
uniform float uGravity;
uniform float uSteam;
uniform vec4 uSteamArea;
uniform float uHaze;
uniform vec4 uHazeArea;
uniform float uTrail;
uniform float uTouchGlow;
uniform float uWake;
uniform float uDayNight;
uniform float uHorizon;
uniform float uTimeOfDay;
uniform float uTimeStop;
uniform float uSkyLanterns;
uniform float uStarHeart;
uniform float uVillageLights;
uniform vec2 uTreeAt;
uniform vec2 uHeartAt;
uniform vec4 uLakeArea;
uniform float uCountdown;
uniform float uBlizzard;
uniform float uSleigh;
uniform float uSmoke;
uniform vec2 uSmokeAt;
uniform float uBioTrail;
uniform float uMoonGlow;
uniform float uWaveSurge;
uniform float uDolphin;
uniform float uBloodMoon;
uniform float uStarRain;
uniform vec2 uCurlAt;
uniform vec2 uCrestAt;
uniform float uWipeRefreezeSec;
uniform float uAccretion;
uniform float uInfall;
uniform float uJets;
uniform vec4 uHoleArea;
uniform float uCockpit;
uniform float uWarp;
uniform float uCityLights;
uniform vec4 uGlobeArea;
uniform vec4 uRadarArea;
uniform vec2 uHomeAt;
uniform vec2 uStormAt;
uniform float uNightLights;
uniform float uPlanetGlow;
uniform float uSupernova;
uniform vec4 uPlanetBig;
uniform vec4 uPlanetMid;
uniform vec4 uPlanetSmall;
uniform float uCrystalBreath;
uniform float uCrystalPulse;
uniform float uAurora;
uniform vec2 uCrystalAt;
uniform float uRingFlow;
uniform float uRingPulse;
uniform float uRingSize;
uniform float uMeteors;
uniform vec2 uVisorAt;
uniform float uStress;

varying vec2 vUv; // 0..1 across the screen, (0,0) = bottom-left

// uFocusDepth is the depth that stays still: nearer pixels move one way, farther ones the other.
// At 0.5 (mid-depth) the largest shift at either end is half of uMovement. At the subject's
// depth, the subject stays put and the world turns around it.

// Smart fit: the sharp image fades into the blurred fill over this distance (UV) at its edges.
const float EDGE_FEATHER = 0.03;

// Unlock zoom in depth: at the start (uUnlock = 1 + unlockZoom) the near side is magnified by
// about UNLOCK_DEPTH * unlockZoom * (1 - uFocusDepth) more than the focus depth, the far side
// shrinks by UNLOCK_DEPTH * unlockZoom * uFocusDepth, and both settle with the zoom. While
// UNLOCK_DEPTH * uFocusDepth <= 1, the far side never reaches past where the screen edges are
// at rest (the zoom-in it rides on gives it that room), so no new edge pixels show.
const float UNLOCK_DEPTH = 1.0;

// Depth layers checked per pixel. More = fewer thin objects skipped at full tilt, fewer = faster.
// 8 is fine on low-end phones.
const int STEPS = 12;
// Halvings of the layer where the march found the surface (binary search). Without them, an
// edge between two layers (a near object against the sky) is guessed by a straight line
// between the two samples, and the guess lands in a different place for every layer, which
// draws the edge two or three times in steps at full tilt. 5 halvings: within ~0.3 px.
const int REFINE = 5;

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

// Image UV is about 1.8x taller than wide on screen (the images are 9:16 to 1:2). The particle
// effects scale v by this so leaves and fireflies come out the right shape, not squashed.
const float TALL = 1.8;

vec2 rotate(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

// One layer of falling leaves: at most one leaf per grid cell, swaying, spinning and tumbling
// (it turns edge-on and back) as the grid scrolls down. Returns the leaf colour and its alpha.
// A leaf never reaches past its cell, so no neighbour cells need checking.
vec4 leafLayer(vec2 p, float cells, float speed, float density, float seed) {
  vec2 q = vec2(p.x, p.y * TALL) * cells;
  q.y += uTime * speed; // v runs bottom-up: the pattern moves down
  vec2 cell = floor(q);
  float r = hash(cell + seed);
  if (r > density) return vec4(0.0);
  float r2 = hash(cell + seed + 17.0);
  vec2 f = fract(q) - 0.5;
  f.x -= 0.22 * sin(uTime * (0.9 + r2) + r * 30.0) + (r2 - 0.5) * 0.2; // sway, and jitter so the grid doesn't show
  f.y -= (r / density - 0.5) * 0.16;
  f = rotate(f, uTime * (0.6 + r2) * sign(r2 - 0.5) + r * 20.0);
  float flip = abs(cos(uTime * (1.2 + 2.0 * r2) + r * 9.0));
  const float LEN = 0.16;
  float t = clamp(f.y / LEN, -1.0, 1.0);
  float edge = 0.075 * (0.25 + 0.75 * flip) * (1.0 - t * t); // half-width: pointed at both ends
  float alpha = (1.0 - smoothstep(edge * 0.7, edge, abs(f.x))) * (1.0 - smoothstep(0.9, 1.0, abs(f.y) / LEN));
  vec3 c = mix(vec3(0.80, 0.18, 0.05), vec3(0.98, 0.55, 0.10), hash(cell + seed + 5.0)); // red to orange
  c = mix(c, vec3(0.95, 0.78, 0.25), step(0.8, hash(cell + seed + 9.0)));             // some yellow
  c *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.012, abs(f.x)));                           // darker midrib
  c *= 0.55 + 0.45 * flip; // the face catches the light, the edge doesn't
  return vec4(c, alpha);
}

// One layer of cherry blossom petals: like leafLayer, but small, round and pink to white,
// drifting sideways with the wind as they fall. Returns the petal colour and its alpha.
// A petal never reaches past its cell.
vec4 petalLayer(vec2 p, float cells, float speed, float density, float seed) {
  vec2 q = vec2(p.x, p.y * TALL) * cells;
  q += vec2(0.35, 1.0) * uTime * speed; // v runs bottom-up: falls, and drifts left
  vec2 cell = floor(q);
  float r = hash(cell + seed);
  if (r > density) return vec4(0.0);
  float r2 = hash(cell + seed + 17.0);
  vec2 f = fract(q) - 0.5;
  f.x -= 0.22 * sin(uTime * (1.1 + r2) + r * 30.0) + (r2 - 0.5) * 0.2;
  f.y -= (r / density - 0.5) * 0.2;
  f = rotate(f, uTime * (0.8 + r2) * sign(r2 - 0.5) + r * 20.0);
  float flip = abs(cos(uTime * (1.5 + 2.0 * r2) + r * 9.0)); // turning edge-on and back
  // An oval with a small notch at its tip.
  vec2 e = f / vec2(0.075 * (0.25 + 0.75 * flip), 0.1);
  float alpha = (1.0 - smoothstep(0.75, 1.0, length(e))) * smoothstep(0.15, 0.35, length(e - vec2(0.0, 0.95)));
  vec3 c = mix(vec3(1.0, 0.68, 0.8), vec3(1.0, 0.93, 0.96), hash(cell + seed + 5.0));
  c *= 0.7 + 0.3 * flip; // the face catches the light, the edge doesn't
  return vec4(c, alpha);
}

// One layer of fireflies: a soft glowing dot wandering in some grid cells, blinking on and off,
// the whole swarm drifting slowly up. Returns brightness.
float fireflyLayer(vec2 p, float cells, float seed) {
  vec2 q = vec2(p.x, p.y * TALL) * cells;
  q.y -= uTime * 0.05;
  vec2 cell = floor(q);
  float r = hash(cell + seed);
  if (r > 0.35) return 0.0;
  float r2 = hash(cell + seed + 7.0);
  vec2 pos = 0.5 + 0.28 * vec2(sin(uTime * (0.35 + 0.3 * r2) + r * 40.0), sin(uTime * (0.28 + 0.25 * r) + r2 * 30.0));
  vec2 d = fract(q) - pos;
  float d2 = dot(d, d);
  float blink = smoothstep(0.2, 0.9, sin(uTime * (0.7 + 0.8 * r2) + r * 60.0));
  return (exp(-d2 * 900.0) + 0.35 * exp(-d2 * 80.0)) * blink;
}

// One layer of dust: an out-of-focus speck (a soft disc with a slightly brighter rim, like a
// camera's bokeh) in some grid cells, wandering slowly and fading in and out, the whole layer
// drifting. Returns brightness. A speck never reaches past its cell.
float dustLayer(vec2 p, float cells, float seed) {
  vec2 q = vec2(p.x, p.y * TALL) * cells + vec2(0.06, 0.04) * uTime;
  vec2 cell = floor(q);
  float r = hash(cell + seed);
  if (r > 0.3) return 0.0;
  float r2 = hash(cell + seed + 7.0);
  vec2 pos = 0.5 + 0.22 * vec2(sin(uTime * (0.21 + 0.2 * r2) + r * 40.0), sin(uTime * (0.17 + 0.2 * r) + r2 * 30.0));
  float radius = 0.1 + 0.13 * r2;
  float d = length(fract(q) - pos) / radius;
  float disc = (1.0 - smoothstep(0.75, 1.0, d)) * (0.7 + 0.3 * smoothstep(0.5, 0.95, d));
  float fade = smoothstep(-0.3, 0.6, sin(uTime * (0.3 + 0.3 * r) + r2 * 50.0));
  return disc * fade * (0.6 + 0.4 * r2);
}

// Mirror UVs at the image edges (valid for -1..2).
vec2 mirrorUv(vec2 p) {
  return 1.0 - abs(1.0 - abs(p));
}

// Smart fit: what fills the screen past the image edge. A blurred, darkened mirror of the
// image (from the tiny uBlur copy, softened with 4 taps), darker further out.
// `outside` = distance past the edge in UV (<= 0 inside).
vec3 edgeFill(vec2 uv, float outside) {
  vec2 m = mirrorUv(uv);
  const float R = 0.02;
  vec3 c = texture2D(uBlur, mirrorUv(m + vec2(R, R))).rgb
         + texture2D(uBlur, mirrorUv(m + vec2(-R, R))).rgb
         + texture2D(uBlur, mirrorUv(m + vec2(R, -R))).rgb
         + texture2D(uBlur, mirrorUv(m + vec2(-R, -R))).rgb;
  return c * 0.25 * (0.7 - 0.35 * smoothstep(0.0, 0.2, outside));
}

// ---- Depth of field (uDof) ----
// Within DOF_SHARP of uFocusDepth a pixel is sharp; past that the blur grows in a straight line,
// to full DOF_RAMP further on. Straight, like a camera's: the depth map is inverse depth, and a
// lens blurs in proportion to the inverse-depth difference from the focus.
const float DOF_SHARP = 0.06;
const float DOF_RAMP = 0.6;
// Blur radius at full blur, in UV across the image (about 7 px on a 1024 px wide image).
const float DOF_RADIUS = 0.007;
// Mip level bias at full blur, scaled by sqrt(amount): wide enough that the 9 reads blend into
// one soft disc instead of 9 copies of a bright point (ignored without mipmaps).
const float DOF_BIAS = 3.0;

// The image at `uv`, blurred by `amount` (0 = sharp, 1 = full): 9 reads on a golden-angle
// spiral that fills a disc (round on screen: TALL squashes it back in v).
// No early exit for sharp pixels: a mipmapped read inside a per-pixel branch can pick the wrong
// mip level on some GPUs. At amount 0 all 9 reads hit the same texel, which is cheap.
vec3 depthOfField(vec2 uv, float amount) {
  vec2 r = amount * DOF_RADIUS * vec2(1.0, 1.0 / TALL);
  float b = sqrt(amount) * DOF_BIAS;
  vec3 c = texture2D(uImage, uv, b).rgb
         + texture2D(uImage, uv + r * vec2(0.250, 0.000), b).rgb
         + texture2D(uImage, uv + r * vec2(-0.319, 0.292), b).rgb
         + texture2D(uImage, uv + r * vec2(0.049, -0.557), b).rgb
         + texture2D(uImage, uv + r * vec2(0.402, 0.525), b).rgb
         + texture2D(uImage, uv + r * vec2(-0.739, -0.131), b).rgb
         + texture2D(uImage, uv + r * vec2(0.700, -0.445), b).rgb
         + texture2D(uImage, uv + r * vec2(-0.234, 0.870), b).rgb
         + texture2D(uImage, uv + r * vec2(-0.446, -0.859), b).rgb;
  return c / 9.0;
}

// ---- Parallax by ray-marching the depth map ----
// For a screen pixel at `base`, a surface at depth h would show the image at base + k*(h - uFocusDepth).
// Walk h from nearest (1) to farthest (0) and stop at the first layer where the depth map
// is at least that near: the frontmost surface wins, so near objects hide what's behind
// them instead of showing their edges twice. Returns h.
float marchDepth(vec2 base, vec2 k) {
  float prevH = 1.0;
  float prevGap = texture2D(uDepth, base + k * (1.0 - uFocusDepth)).r - 1.0; // <= 0
  for (int i = 1; i <= STEPS; i++) {
    float layer = 1.0 - float(i) / float(STEPS);
    float gap = texture2D(uDepth, base + k * (layer - uFocusDepth)).r - layer;
    if (gap >= 0.0) {
      // Crossed the surface between prevH (in front of it) and layer (on or behind it).
      // Halve that span REFINE times, then interpolate within what's left.
      float front = prevH;
      float frontGap = prevGap;
      float back = layer;
      float backGap = gap;
      for (int j = 0; j < REFINE; j++) {
        float mid = 0.5 * (front + back);
        float midGap = texture2D(uDepth, base + k * (mid - uFocusDepth)).r - mid;
        if (midGap >= 0.0) {
          back = mid;
          backGap = midGap;
        } else {
          front = mid;
          frontGap = midGap;
        }
      }
      return mix(front, back, frontGap / min(frontGap - backGap, -0.0001));
    }
    prevH = layer;
    prevGap = gap;
  }
  return 0.0;
}

// ---- Gaps behind near objects ----
// Tilting slides a near object off background the photo doesn't have. The march then lands on
// the object's edge in depth.png, the soft ramp from near down to far, and stretches the pixels
// there across the gap, so bright details at the edge (spray, lights) smear into spikes. Where
// that happens, show the background just past the ramp instead, on the side the ray came from
// (+k): the gap fills with stretched background, which reads as more background.
// Width of that ramp: dilate 3 + blur 1 in `npm run depth` ≈ 6 px, as UV across the image.
const float GAP_RAMP = 0.007;
// With the background layer: the last bit of the ramp below the object's top (0..1 up the
// ramp) fades from bg.webp to the ramp's own pixels, so the object's outline stays crisp.
const float BG_TOP = 0.92;

// The image point the march lands on for screen point `base`, before the gap fill. The stress
// test measures the gaps with this: the fill changes what a gap shows, not how big it is.
vec2 marchUv(vec2 base, vec2 k) {
  return base + k * (marchDepth(base, k) - uFocusDepth);
}

// The image point that screen point `base` shows: the march, then the gap fill.
// Also, for the background layer (uBg): `gap` = how much this pixel is a gap (0..1) and
// `behind` = where bg.webp shows what the gap reveals.
vec2 parallaxUv(vec2 base, vec2 k, out float gap, out vec2 behind) {
  float h = marchDepth(base, k);
  vec2 uv = base + k * (h - uFocusDepth);
  vec2 dir = vec2(k.x, k.y * TALL); // k in pixel proportions
  float len = length(dir);
  vec2 ramp = dir / max(len, 1e-6) * vec2(GAP_RAMP, GAP_RAMP / TALL);
  float nearSide = texture2D(uDepth, uv - ramp).r;
  float farSide = texture2D(uDepth, uv + ramp).r;
  float drop = nearSide - farSide;
  // How fast the depth falls along the tilt, times the tilt: the march shows a pixel here
  // about 1 / (1 + steep) as wide as it is. A slope (steep < 1) only stretches a little and is
  // left alone; a wall stretches a lot and gets the background. At rest steep is 0.
  float steep = len * drop / (2.0 * GAP_RAMP);
  // Where on the wall the ray landed: 0 = its foot (background), 1 = its top (the object).
  // Fading out at both ends keeps the result continuous with the object and the background.
  float t = (h - farSide) / max(drop, 0.001);
  float onWall = smoothstep(0.75, 1.5, steep) * smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.85, 1.0, t));
  // The background layer: what the gap really shows is the background at its own depth
  // (farSide), which in the image is hidden under the object. bg.webp has it painted there.
  // No fade at the foot: there bg.webp is the image itself, so it joins up on its own.
  gap = smoothstep(0.75, 1.5, steep) * (1.0 - smoothstep(BG_TOP, 1.0, t));
  behind = base + k * (farSide - uFocusDepth);
  return uv + ramp * onWall;
}

// Water: blue / cyan pixels that aren't sky (sky has depth ~0).
float waterMask(vec3 c, float depth) {
  return smoothstep(0.1, 0.35, c.b - c.r)
       * smoothstep(0.2, 0.5, max(c.g, c.b))
       * smoothstep(0.03, 0.12, depth);
}

// The image at `uv`, softened by the depth of field when uDof is on (uniform branch).
vec3 sampleImage(vec2 uv, float depth) {
  // Past the image edge (smart fit) read its mirror image, like the edge fill it fades into:
  // the texture's clamped edge pixels would show as streaks there.
  uv = mirrorUv(uv);
  if (uDof > 0.0) {
    return depthOfField(uv, uDof * clamp((abs(depth - uFocusDepth) - DOF_SHARP) / DOF_RAMP, 0.0, 1.0));
  }
  return texture2D(uImage, uv).rgb;
}

// ---- Moving parts of the picture ----
// These move what's in the image itself, not a layer on top: they change where the image is
// read. They run on the point the parallax march found, so they don't change its gaps or the
// stretch check, and they're small (a few px), so they don't pull in what's past the edges.

// Ripple: water pixels shift back and forth in a flowing pattern of wide, thin ripples (water
// seen at a low angle), finer further away. Returns the shift in UV.
vec2 rippleShift(vec2 uv, float depth) {
  float fine = mix(2.2, 1.0, smoothstep(0.1, 0.7, depth));
  vec2 p = vec2(uv.x * 14.0, uv.y * 70.0) * fine;
  float t = uTime;
  vec2 s = vec2(noise(p + vec2(t * 0.5, t * 0.8)), noise(p * 1.6 + vec2(-t * 0.7, t * 0.4) + 17.0)) - 0.5;
  return s * vec2(0.004, 0.0036) * (0.6 + 0.6 * depth);
}

// Drift: the far sky warps slowly, two sizes of swirl on top of each other, so clouds and
// nebulae billow. Returns the shift in UV (up to about 1% of the image).
vec2 driftShift(vec2 uv) {
  vec2 p = vec2(uv.x, uv.y * TALL) * 3.0;
  float t = uTime * 0.25;
  vec2 s = vec2(noise(p + vec2(t, 0.3 * t)), noise(p + vec2(4.7, 1.9) - vec2(0.4 * t, t))) - 0.5;
  s += 0.5 * (vec2(noise(p * 2.3 + vec2(-t, t) * 1.5 + 9.1), noise(p * 2.3 + vec2(t, 0.7 * t) * 1.5 + 3.3)) - 0.5);
  return s * 0.02 * vec2(1.0, 1.0 / TALL);
}

// Wind: inside uWindArea, hair, cloth, grass and leaves sway. A wave runs along the wind with a
// faster flutter on top, and gusts come and go. The box's edges (where hair meets the head, a
// stem the ground) stay put; the middle moves most. Returns the shift in UV.
const float WIND_AMP = 0.007; // UV across the image at full strength (~6 px)
vec2 windShift(vec2 uv) {
  vec2 f = (uv - uWindArea.xy) / max(uWindArea.zw - uWindArea.xy, 0.001);
  float m = smoothstep(0.0, 0.3, f.x) * smoothstep(0.0, 0.3, 1.0 - f.x)
          * smoothstep(0.0, 0.3, f.y) * smoothstep(0.0, 0.3, 1.0 - f.y);
  vec2 p = vec2(uv.x, uv.y * TALL) * 9.0;
  float gust = 0.55 + 0.45 * sin(uTime * 0.45) * sin(uTime * 0.27 + 1.0);
  float n = noise(p * 0.5 + vec2(uTime * 0.6, 0.0));
  float wave = sin(uTime * 2.2 + p.x * 0.9 - p.y * 0.6 + n * 4.0);
  float flutter = 0.3 * sin(uTime * 5.1 + p.y * 2.3 + n * 9.0);
  return vec2(wave + flutter, 0.4 * wave * flutter + 0.15 * sin(uTime * 1.7 + p.x)) * vec2(1.0, 1.0 / TALL) * WIND_AMP * gust * m;
}

// Spin and fall make something move steadily, which a still picture can't do forever: each point
// is read from a little way back along the motion, swinging forward over a cycle and jumping
// back. Two reads half a cycle apart cross-fade so that the jumps never show (a "flow map").
// A read at phase p (0..1 through the cycle) is (p - 0.5) cycles of motion back; its weight is
// 1 - |2p - 1|, so it's at full weight exactly when it reads the picture as it is. The cycle is
// offset by a slow noise across the picture, so the cross-fade doesn't pulse all at once.

// Spin: the disk in uSpinArea, turned by uSpinAngle, as a unit circle (its edge at radius 1).
vec2 toDisk(vec2 uv) {
  vec2 p = rotate(vec2(uv.x - uSpinArea.x, (uv.y - uSpinArea.y) * TALL), -uSpinAngle);
  return p / max(vec2(uSpinArea.z, uSpinArea.w * TALL), 0.001);
}
vec2 fromDisk(vec2 d) {
  vec2 p = rotate(d * vec2(uSpinArea.z, uSpinArea.w * TALL), uSpinAngle);
  return uSpinArea.xy + vec2(p.x, p.y / TALL);
}
// Turn rate at the disk's edge (rad/s at spin 1); the inside turns faster, like a real disk
// (1 / r^1.5, capped at SPIN_INNER of the radius). Each read swings SPIN_SPEED * SPIN_CYCLE per
// cycle: kept small, so the two cross-faded reads stay close and don't show as a double image.
const float SPIN_SPEED = 0.1;
const float SPIN_CYCLE = 1.0;
const float SPIN_INNER = 0.7;

// Fall: how fast the water drops (UV/s at fall 1), and the cycle of its reads.
const float FALL_SPEED = 0.07;
const float FALL_CYCLE = 0.8;
// The falling water inside uFallArea: light and not colourful (not the rocks, not the blue sky),
// faded out at the sides and ends of the area.
float fallMask(vec2 uv, vec3 plain) {
  vec2 f = (uv - uFallArea.xy) / max(uFallArea.zw - uFallArea.xy, 0.001);
  float box = smoothstep(0.0, 0.2, f.x) * smoothstep(0.0, 0.2, 1.0 - f.x)
            * smoothstep(0.0, 0.08, f.y) * smoothstep(0.0, 0.08, 1.0 - f.y);
  float l = dot(plain, vec3(0.299, 0.587, 0.114));
  float sat = max(max(plain.r, plain.g), plain.b) - min(min(plain.r, plain.g), plain.b);
  return box * smoothstep(0.4, 0.65, l) * (1.0 - smoothstep(0.3, 0.5, sat));
}

// ---- Rain on glass (uGlass) ----
// Drops on a pane just in front of the scene, over uGlassArea. Big ones slide down in columns
// with a trail of small ones; little ones sit still and slowly come and go. Each drop is a tiny
// lens: it shows the view behind it flipped and magnified (the image read at an offset), with a
// dark rim and a highlight. The pane is near (GLASS_DEPTH), so it moves with the tilt like
// near objects.
const float GLASS_DEPTH = 0.95;
// How far a drop's lens reaches, in drop radii (more = a wider, more flipped view).
const float GLASS_LENS = 2.2;

// A drop at `d` from its centre, in its radii. Returns vec4(read offset in radii, coverage,
// shade: + highlight, - rim).
vec4 dropLens(vec2 d) {
  float r = length(d);
  float body = 1.0 - smoothstep(0.8, 1.0, r);
  vec2 offset = -d * GLASS_LENS * (0.6 + 0.4 * r * r) * body; // flipped, bent more near the rim
  float rim = smoothstep(0.5, 0.95, r);
  vec2 h = d - vec2(-0.3, 0.35);
  float highlight = exp(-dot(h, h) * 30.0);
  return vec4(offset, body, (highlight - 0.5 * rim) * body);
}

// All the drops at pane point g (base UV moved with the pane). Returns vec4(read offset in UV,
// coverage, shade).
vec4 glassDrops(vec2 g) {
  vec2 q = vec2(g.x, g.y * TALL); // square units: 1 = the image width
  vec4 best = vec4(0.0);

  // Sliding drops: COLS columns, each scrolling down at its own speed, a drop in some cells.
  const float COLS = 7.0;
  const float CELL = 0.55; // cell height
  float col = floor(q.x * COLS);
  float rc = hash(vec2(col, 1.7));
  vec2 c = vec2(q.x * COLS, (q.y + uTime * (0.03 + 0.05 * rc)) / CELL); // v up: + time moves drops down
  vec2 cell = floor(c);
  float r = hash(cell + 11.0);
  if (r < 0.6) {
    float r2 = hash(cell + 23.0);
    float size = 0.022 + 0.018 * r2;                      // radius
    float dropY = 0.2 + 0.25 * r;                          // in the cell, 0..1 bottom-up
    float x = (fract(c.x) - 0.5) / COLS
            - 0.012 * sin(c.y * 6.0 + r * 20.0) - 0.02 * (r2 - 0.5); // wobbles down the pane
    float y = (fract(c.y) - dropY) * CELL;                 // above the drop: +
    vec2 d = vec2(x, y * (y < 0.0 ? 0.85 : 1.15)) / size;  // heavier at the bottom
    vec4 drop = dropLens(d);
    drop.xy *= size;
    best = drop;
    // Its trail: small drops left behind above it, smaller further up.
    float up = y - size;
    if (up > 0.0 && up < 0.18) {
      const float SPACING = 0.022;
      float i = floor(up / SPACING);
      float ri = hash(vec2(i, r * 91.0));
      float small = size * 0.35 * (1.0 - up / 0.18) * (0.6 + 0.4 * ri);
      vec2 td = vec2(x - 0.006 * (ri - 0.5), mod(up, SPACING) - SPACING * 0.5) / max(small, 0.001);
      vec4 trail = dropLens(td) * step(0.3, ri);
      trail.xy *= small;
      if (trail.z > best.z) best = trail;
    }
  }

  // Still drops: one per cell in some cells, appearing and drying up slowly.
  vec2 s = q * 26.0;
  vec2 sc = floor(s);
  float rs = hash(sc + 5.0);
  if (rs < 0.5) {
    float rs2 = hash(sc + 9.0);
    float fade = smoothstep(-0.2, 0.4, sin(uTime * 0.25 * (0.5 + rs) + rs2 * 40.0));
    vec2 pos = 0.3 + 0.4 * vec2(rs2, hash(sc + 13.0));
    float small = (0.1 + 0.15 * rs) * fade; // in cells: shrinks to nothing as it dries
    vec4 still = dropLens((fract(s) - pos) / max(small, 0.001));
    still.xy *= small / 26.0;
    if (still.z > best.z) best = still;
  }

  return vec4(best.x, best.y / TALL, best.z, best.w);
}

// ---- Tilt light (uLight) ----
// The depth map's slope gives each pixel a surface direction. A light from the upper left that
// swings with the tilt brightens the sides facing it and darkens the others, and a highlight
// slides over surfaces as the phone turns (shinier: water and bright pixels). Flat areas keep
// their colour: only the relief changes. Steep slopes are skipped: those are where an object
// meets what's behind it (its outline), not a surface.
// Slope measured over LIGHT_STEP (UV across the image, ~10 px) each way: wide enough that the
// depth map's 8-bit steps don't show as grain.
const float LIGHT_STEP = 0.01;
// How much the slope turns the surface (more = deeper relief).
const float LIGHT_RELIEF = 0.35;
// Slopes up to this are surfaces; an outline's ramp measures ~25 (0.5 over 2 * LIGHT_STEP).
const float LIGHT_MAX_SLOPE = 4.0;
vec3 tiltLight(vec3 color, vec2 uv, float depth, float water, float luma) {
  vec2 dx = vec2(LIGHT_STEP, 0.0);
  vec2 dy = vec2(0.0, LIGHT_STEP / TALL);
  float r = texture2D(uDepth, uv + dx).r;
  float l0 = texture2D(uDepth, uv - dx).r;
  float u = texture2D(uDepth, uv + dy).r;
  float d = texture2D(uDepth, uv - dy).r;
  vec2 slope = vec2(r - l0, u - d) / (2.0 * LIGHT_STEP);
  float len = length(slope);
  // An outline also bends the depth sharply: one side jumps while the other doesn't. A surface
  // is nearly straight over this distance, so a bend of more than a few levels is an outline.
  float bendX = abs(r + l0 - 2.0 * depth);
  float bendY = abs(u + d - 2.0 * depth);
  // Just outside an object, one tap reaches the foot of its outline and the others don't: a
  // small, one-sided change that a fixed bend limit lets through (a thin bright ring around
  // everything, LIGHT_STEP away). On a surface the change is two-sided: bend is small next to it.
  float oneSided = max(bendX / (abs(r - l0) + 0.006), bendY / (abs(u - d) + 0.006));
  float surface = (1.0 - smoothstep(LIGHT_MAX_SLOPE, 2.5 * LIGHT_MAX_SLOPE, len))
                * (1.0 - smoothstep(0.012, 0.035, max(bendX, bendY)))
                * (1.0 - smoothstep(0.3, 0.6, oneSided));
  slope *= min(1.0, LIGHT_MAX_SLOPE / max(len, 0.001)); // near an outline, no steeper than a surface
  vec3 n = normalize(vec3(-slope * LIGHT_RELIEF, 1.0));
  vec3 l = normalize(vec3(-0.45 + 0.4 * uOffset.x, 0.55 + 0.4 * uOffset.y, 0.7));
  vec3 v = normalize(vec3(0.6 * uOffset, 1.0)); // towards the viewer, who moves with the tilt
  vec3 h = normalize(l + v);
  float diffuse = dot(n, l) - l.z;                                  // 0 on a flat surface
  float spec = max(pow(max(dot(n, h), 0.0), 20.0) - pow(h.z, 20.0), 0.0); // 0 on a flat surface
  float gloss = 0.3 + 0.7 * max(water, smoothstep(0.45, 0.85, luma));
  float amount = uLight * surface;
  return color * (1.0 + diffuse * 0.8 * amount) + (0.5 + 0.5 * color) * spec * gloss * 0.7 * amount;
}

// ---- Sky traffic (uTraffic) ----
// Flying cars: lanes of small lights crossing the far city at a few depths, each lane at its
// own height, slope and speed, going either way, with a short light trail. A lane is hidden
// wherever the scene is nearer than it, so the cars pass behind buildings.
vec3 skyTraffic(vec2 base, vec2 k, float depth) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float layer = 0.1 + 0.06 * fi; // lane depth, far to nearer
    vec2 p = base + k * (layer - uFocusDepth);
    float h1 = hash(vec2(fi, 4.1));
    float h2 = hash(vec2(fi, 8.3));
    float h3 = hash(vec2(fi, 2.9));
    float dir = h2 > 0.5 ? 1.0 : -1.0;
    float laneV = 0.3 + 0.55 * h1 + (p.x - 0.5) * (h3 - 0.5) * 0.12;
    float speed = 0.02 + 0.08 * layer + 0.015 * h3; // UV/s: nearer lanes look faster
    float gap = 0.16 + 0.2 * h3;                    // UV between car slots
    float s = (p.x - dir * uTime * speed) / gap;
    float car = floor(s);
    float hc = hash(vec2(car, fi + 1.3));
    if (hc > 0.55) continue; // empty slot
    float along = (fract(s) - 0.5) * gap * dir;     // + ahead of the car, - behind it
    float across = (p.y - laneV) * TALL;
    float size = 0.002 + 0.005 * layer;
    float head = exp(-(along * along + across * across) / (size * size));
    float trail = step(along, 0.0) * exp(along / (size * 14.0)) * exp(-across * across / (size * size * 0.25));
    vec3 c = hc < 0.22 ? vec3(1.0, 0.92, 0.8) : hc < 0.38 ? vec3(1.0, 0.35, 0.45) : hc < 0.47 ? vec3(0.4, 0.9, 1.0) : vec3(1.0, 0.45, 1.0);
    sum += c * (head * 2.0 + trail * 0.5) * (1.0 - smoothstep(layer, layer + 0.06, depth));
  }
  return sum;
}

// ---- Lens flare (uFlare) ----
// From the light at uFlareAt: a glow around it, and ghosts (light bouncing inside a camera lens)
// on the line from it through the middle of the screen. The light is as far as anything gets
// (depth 0), so it moves with the far layer; the ghosts swing against the tilt, the further along
// the line the more, like a real lens.
const float FLARE_SWING = 0.08;
float flareDisc(vec2 p, vec2 at, float radius) {
  return 1.0 - smoothstep(radius * 0.6, radius, length((p - at) * vec2(1.0, TALL)));
}
float flareRing(vec2 p, vec2 at, float radius) {
  float d = length((p - at) * vec2(1.0, TALL)) / radius;
  return smoothstep(0.75, 0.92, d) * (1.0 - smoothstep(0.92, 1.0, d));
}
vec3 lensFlare(vec2 base, vec2 k, vec2 center) {
  vec2 light = uFlareAt + k * uFocusDepth; // the screen point (in base UV) that shows it
  vec2 axis = center - uOffset * FLARE_SWING - light;
  vec3 tint = texture2D(uBlur, uFlareAt).rgb;
  tint = 0.3 + 0.7 * tint / max(max(tint.r, max(tint.g, tint.b)), 0.05); // its hue, full brightness
  float d = length((base - light) * vec2(1.0, TALL));
  vec3 c = tint * (exp(-d * 14.0) * 0.22 + exp(-d * d * 1500.0) * 0.25);
  c += tint * vec3(1.0, 0.7, 0.4) * flareDisc(base, light + axis * 0.5, 0.022) * 0.1;
  c += tint * vec3(0.55, 1.0, 0.7) * flareDisc(base, light + axis * 1.3, 0.05) * 0.05;
  c += tint * vec3(0.7, 0.6, 1.0) * flareRing(base, light + axis * 1.65, 0.1) * 0.09;
  c += tint * vec3(1.0, 0.85, 0.6) * flareDisc(base, light + axis * 2.05, 0.014) * 0.14;
  return c;
}

// ---- Snow (uSnow) ----
// The snow's own clock (it can stop, see stopTime), how far a flake smears along its fall, and how still it is.
float snowTime = 0.0;
float snowSmear = 0.16;
float snowStill = 0.0;

// How far the wind has carried the air by time t, in image widths: gusts and lulls. (Added up over time
// already, so that a gust never makes the flakes jump.)
float windRun(float t) {
  return 0.07 * t + 0.2 * sin(t * 0.23) + 0.07 * sin(t * 0.61 + 1.3) + 0.025 * sin(t * 1.37);
}

// One layer of snowflakes. `fall` = its speed in image widths per second, `radius` in cells, `soft` = how
// blurred (0..1). What keeps it from looking like a pattern: every column falls at its own speed, eddies
// carry neighbours along together, it's thick in some places and thin in others, and each flake tumbles.
// A flake never reaches past its cell. Returns coverage.
float snowLayer(vec2 p, float cells, float fall, float density, float radius, float soft, float seed) {
  float t = snowTime;
  vec2 s = vec2(p.x, p.y * TALL);
  vec2 eddy = s * 2.4 + seed * 3.7;
  s += 0.05 * (vec2(noise(eddy + vec2(0.13, 0.19) * t), noise(eddy + vec2(31.0 - 0.15 * t, 0.11 * t))) - 0.5);
  s.x += windRun(t) * (0.35 + fall * 4.5); // v runs bottom-up: falls, and drifts left
  vec2 q = s * cells;
  float column = hash(vec2(floor(q.x), seed));
  q.y += t * fall * cells * (0.7 + 0.6 * column) + column * 57.0;
  vec2 cell = floor(q);
  float r = hash(cell + seed);
  if (r > density * smoothstep(0.2, 0.75, noise(cell * 0.21 + seed)) * 1.5) return 0.0;
  float r2 = hash(cell + seed + 17.0);
  float r3 = hash(cell + seed + 29.0);
  float size = radius * (0.4 + 0.6 * r2 * r2);
  vec2 room = vec2(0.46 - radius, 0.4 - radius);
  vec2 f = fract(q) - 0.5;
  f.x -= room.x * (0.65 * sin(t * (0.4 + 0.6 * r2) + r3 * 40.0) + 0.35 * sin(t * (1.1 + 0.9 * r3) + r2 * 40.0));
  f.y -= room.y * (r3 * 1.4 - 0.7);
  f.y /= 1.0 + min(snowSmear * fall * 9.0, room.y / radius);
  f = rotate(f, r3 * 6.28318 + t * (r2 - 0.5) * 2.0);
  float turn = abs(cos(t * (0.7 + 1.3 * r3) + r2 * 20.0)); // seen flat, then edge-on
  f.x /= 0.6 + 0.4 * turn;
  float glint = 0.65 + 0.35 * turn + 0.5 * snowStill * pow(turn, 8.0);
  return (1.0 - smoothstep(size * (1.0 - soft), size, length(f))) * (0.5 + 0.5 * r2) * glint;
}

// All of it, from far to near up to uSnowFront: each layer is hidden behind what's nearer. It has no light of
// its own: pale and faint in the dark, bright and warm in front of a lamp.
vec3 fallingSnow(vec3 color, vec2 uv, vec2 base, vec2 k, float depth) {
  float a = 0.0;
  for (int i = 0; i < 6; i++) {
    float n = float(i) / 5.0; // 0 = farthest
    float d = mix(0.07, 1.0, n * (0.55 + 0.45 * n)) * uSnowFront;
    float cells = 46.0 * pow(0.074, n);
    float flake = snowLayer(base + k * (d - uFocusDepth), cells, 0.042 + 0.2 * n * n, mix(0.5, 0.16, n),
                            0.13 + 0.05 * n, mix(0.65, 0.95, n * n), 3.0 + 2.0 * float(i));
    // The nearest are out of focus: big and faint.
    a = max(a, flake * mix(0.75, 1.0, sin(n * 3.14159)) * (1.0 - 0.6 * smoothstep(0.7, 1.0, n)) * (1.0 - smoothstep(d, d + 0.05, depth)));
  }
  vec3 around = texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb;
  float lit = smoothstep(0.04, 0.45, max(around.r, 0.8 * around.b));
  vec3 snow = vec3(0.6, 0.7, 0.9) * (0.75 + 0.3 * lit) + around * vec3(0.75, 0.55, 0.35);
  return mix(color, min(snow, vec3(1.15)), min(a * (0.6 + 0.55 * lit) * (1.0 + 0.35 * snowStill), 1.0) * uSnow);
}

// ---- Frost (uFrost) ----
// Ice on the inside of a window: the view behind goes blurry and pale, thicker towards the edges
// of the pane, with needles of ice. The pane sits at FROST_DEPTH (lib/interact.ts has it too);
// what's nearer than FROST_BEHIND (the frame, things on the sill) stays in front of it.
const float FROST_DEPTH = 0.65;
const float FROST_BEHIND = 0.45;
// Ridged noise: thin bright lines where the noise crosses its middle.
float ridge(vec2 p) {
  return 1.0 - abs(2.0 * noise(p) - 1.0);
}
vec3 frostedGlass(vec3 color, vec2 uv, vec2 g, float depth) {
  vec2 f = (g - uFrostArea.xy) / max(uFrostArea.zw - uFrostArea.xy, 0.001);
  float inside = step(0.0, f.x) * step(f.x, 1.0) * step(0.0, f.y) * step(f.y, 1.0);
  float glass = inside * (1.0 - smoothstep(FROST_BEHIND, FROST_BEHIND + 0.1, depth));
  vec2 q = vec2(g.x, g.y * TALL);
  float warp = noise(q * 9.0);
  // Needles of ice in two directions, broken up and bent a little, on a cloudy base. (Bent by
  // moving the point, not turning it: a turn grows with distance and draws swirls.)
  vec2 bent = q + 0.035 * vec2(warp, noise(q * 9.0 + 31.0));
  float needles = pow(ridge(rotate(bent, 0.6) * vec2(75.0, 11.0)), 5.0) * smoothstep(0.3, 0.7, noise(q * 14.0 + 7.0))
                + pow(ridge(rotate(bent, -0.75) * vec2(75.0, 11.0) + 50.0), 5.0) * smoothstep(0.3, 0.7, noise(q * 14.0 + 77.0));
  float grain = noise(q * 160.0);
  float ice = 0.45 * noise(q * 22.0) + 0.35 * needles + 0.2 * grain;
  vec2 e = min(f, 1.0 - f);
  float edge = 1.0 - smoothstep(0.0, 0.42, min(e.x, e.y * 1.6) + 0.16 * (warp - 0.5));
  float wiped = texture2D(uWipe, g).r;
  // The ice breaks the wiped edge up a little (never where nothing was wiped).
  float clear = smoothstep(0.2, 0.6, wiped + (0.6 * noise(q * 22.0) + 0.4 * noise(q * 55.0) - 0.5) * 0.45 * smoothstep(0.0, 0.2, wiped));
  float cover = clamp((0.62 + 0.38 * edge) * uFrost, 0.0, 1.0) * glass * (1.0 - clear);
  vec3 blurred = texture2D(uBlur, clamp(uv + (vec2(warp, grain) - 0.5) * 0.03, 0.0, 1.0)).rgb;
  vec3 frosted = blurred * 0.85 + vec3(0.5, 0.64, 0.85) * (0.1 + 0.5 * ice * (0.35 + 0.65 * edge));
  color = mix(color, frosted, cover);
  return color;
}

// ---- Mist (uMist) ----
// Banks of mist rolling over the city. They float at MIST_DEPTH (lib/interact.ts has it too): in
// front of the city, behind what's nearer than MIST_BEHIND.
const float MIST_DEPTH = 0.12;
const float MIST_BEHIND = 0.35;
// 1 inside an area, fading out at its edges. An area that reaches the image's side stays full there.
float softArea(vec2 p, vec4 area, float edge) {
  vec2 f = (p - area.xy) / max(area.zw - area.xy, 0.001);
  float left = max(smoothstep(0.0, edge, f.x), step(area.x, 0.001));
  float right = max(smoothstep(0.0, edge, 1.0 - f.x), step(0.999, area.z));
  float bottom = max(smoothstep(0.0, edge, f.y), step(area.y, 0.001));
  float top = max(smoothstep(0.0, edge, 1.0 - f.y), step(0.999, area.w));
  return left * right * bottom * top;
}
// `m` = the point on the mist's layer, `light` = how lit the city below is (0 in a blackout), `tint` = the
// mist's own light. For uMist, and for uHaze with its own area and tint.
vec3 rollingMist(vec3 color, vec2 uv, vec2 m, float depth, float light, vec4 area, float strength, vec3 tint) {
  float open = softArea(m, area, 0.25) * (1.0 - smoothstep(MIST_BEHIND, MIST_BEHIND + 0.1, depth));
  vec2 q = vec2(m.x, m.y * TALL);
  float curl = noise(q * 5.0 + vec2(-uTime * 0.05, uTime * 0.04));
  float n = 0.6 * noise(q * vec2(2.6, 5.0) + vec2(uTime * 0.07, curl * 0.9))
          + 0.4 * noise(q * vec2(6.0, 11.0) + vec2(uTime * 0.13, curl * 1.4));
  float wiped = texture2D(uWipe, m).r;
  // The wiped edge curls with the mist (never where nothing was wiped).
  float clear = smoothstep(0.1, 0.65, wiped + (curl - 0.5) * 0.5 * smoothstep(0.0, 0.2, wiped));
  // Where it's cleared, the haze painted in the picture thins out too.
  color = mix(color, max(color - 0.1, 0.0) * 1.35, clear * open * strength);
  vec3 around = texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb;
  vec3 mist = (around * 0.7 + tint) * mix(0.3, 1.0, light) * (0.8 + 0.4 * n);
  return mix(color, mist, (0.35 + 0.65 * smoothstep(0.3, 0.6, n)) * open * strength * (1.0 - clear));
}

// ---- Puddles (uRings) ----
// Rings spreading over wet ground, flat on it: wide and quick near the viewer, thin and small far
// away. The ground is flat, so its depth rises evenly from 0 at the horizon (the top of uPuddleArea) to
// PUDDLE_NEAR at the bottom (lib/interact.ts has it too); anything else in the picture stays dry.
const float PUDDLE_NEAR = 0.86;
const float RING_LIFE = 2.4;    // seconds (lib/interact.ts has it too)
const float RING_SPEED = 0.33;  // in heights of the viewer's eye above the ground, per second
const float RING_WAVES = 38.0;  // radians per eye height
const float PUDDLE_LENS = 1.1;  // focal length, in image widths
// Returns vec3(shift in UV, how much the water catches the light: + on a crest, - in a trough).
vec3 puddleRings(vec2 uv, float depth) {
  float below = uPuddleArea.w - uv.y;
  float f = below / max(uPuddleArea.w - uPuddleArea.y, 0.001);
  float wet = (1.0 - smoothstep(0.02, 0.05, abs(depth - PUDDLE_NEAR * f))) * smoothstep(0.06, 0.16, f)
            * step(uPuddleArea.x, uv.x) * step(uv.x, uPuddleArea.z);
  if (wet <= 0.0) return vec3(0.0);
  below *= TALL;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec4 ring = uRings[i];
    if (ring.w <= 0.0) continue;
    // From the ring's centre to here, along the ground.
    float from = max(uPuddleArea.w - ring.y, 0.001) * TALL;
    vec2 d = vec2((uv.x - ring.x) / below, PUDDLE_LENS * (1.0 / below - 1.0 / from));
    float r = length(d);
    float x = r - RING_SPEED * ring.z; // + = the ring isn't here yet
    float envelope = x > 0.0 ? exp(-x * x * 900.0) : exp(x * 9.0);
    float left = 1.0 - ring.z / RING_LIFE;
    float wave = cos(x * RING_WAVES) * envelope * left * smoothstep(0.0, 0.06, ring.z) * ring.w;
    sum += vec3(0.5 * d.x / max(r, 0.001), 1.0, 1.0) * wave;
  }
  // Reflections swing most up and down, and more on water close by.
  return clamp(sum, -1.5, 1.5) * vec3(vec2(0.04) * below, 1.0) * wet;
}

// ---- Lantern (uLantern) ----
// How much of the light here comes from the lantern (0..1): all of it on the lantern, less on the
// near things around it, and on what's warm further off (walls, a cafe).
float lanternReach(vec2 uv, float depth) {
  float body = 1.0 - smoothstep(0.85, 1.15, length((uv - uLanternArea.xy) / max(uLanternArea.zw, 0.001)));
  vec2 d = (uv - uLanternArea.xy) * vec2(1.0, TALL);
  float d2 = dot(d, d);
  float near = smoothstep(0.3, 0.5, depth);
  // Warm by area (uBlur), not by pixel: a lamp's white core would drop out of its own light.
  vec3 around = texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb;
  float warm = smoothstep(0.0, 0.2, around.r - around.b) * smoothstep(0.03, 0.1, depth);
  warm *= 1.0 - step(0.001, uFrost); // what's warm behind a window has its own lights
  return max(body * near, max(near * exp(-d2 * 2.5), warm * exp(-d2 * 1.8) * 0.85));
}
vec3 lanternLight(vec3 color, float reach) {
  float luma = dot(color, vec3(0.299, 0.587, 0.114));
  // Out: only the city's violet light is left on it. Bright things lose the most.
  vec3 dark = mix(vec3(0.55, 0.38, 0.9), vec3(0.4, 0.5, 0.78), step(0.001, uFrost)) * luma / (1.0 + 4.0 * luma);
  color = mix(color, dark, reach * clamp(uLantern.y, 0.0, 1.0) * uLantern.x);
  return color * (1.0 + reach * max(-uLantern.y, 0.0) * uLantern.x);
}

// ---- Hovering car (uHover) ----
// Inside uCarArea, what's nearer than CAR_EDGE is the car. Low in the box the limit is higher: the car
// is nearest there, and other near things (plants on a balcony) reach into the corner. At the top it's lower,
// for a thin rear wing, but not in the top corners, where no car is.
const float CAR_EDGE = 0.41;
const float CAR_EDGE_LOW = 0.7;
const float CAR_EDGE_HIGH = 0.31;
const float CAR_DEPTH = 0.85;  // the depth its pose turns and grows around (lib/interact.ts has it too)
float carMask(vec2 uv, float depth) {
  vec2 f = (uv - uCarArea.xy) / max(uCarArea.zw, 0.001);
  float edge = mix(CAR_EDGE_LOW, CAR_EDGE, smoothstep(-0.6, -0.4, f.y));
  edge = mix(edge, CAR_EDGE_HIGH, smoothstep(0.7, 0.85, f.y));
  return step(abs(f.x), f.y > 0.75 ? 0.86 : 1.0) * step(abs(f.y), 1.0) * step(edge, depth);
}
// Where bg.webp stands in for the picture: the car's box and the light below its thrusters (background.mjs
// paints both away), fading out around it.
float carPlate(vec2 uv) {
  vec2 f = abs(uv - uCarArea.xy) / max(uCarArea.zw, 0.001);
  return (1.0 - smoothstep(1.05, 1.2, f.x)) * (1.0 - smoothstep(1.4, 1.7, f.y));
}
// The depth of the background it uncovers: what's just above and just below its box, joined by a straight
// line (the towers behind it run on upright).
float carBehind(vec2 uv) {
  float top = uCarArea.y + uCarArea.w + 0.02;
  float bottom = uCarArea.y - uCarArea.w - 0.02;
  float above = texture2D(uDepth, vec2(uv.x, top)).r;
  float below = texture2D(uDepth, vec2(uv.x, bottom)).r;
  return min(mix(below, above, clamp((uv.y - bottom) / (top - bottom), 0.0, 1.0)), CAR_EDGE);
}
// How large the car is drawn on a screen that shows `width` of the image: all of it, with room to lean and
// float, but never larger than in the picture.
float carFit(float width) {
  float room = 0.5 * width - 0.02 - uMovement * (CAR_DEPTH - uFocusDepth);
  return clamp(room / max(uCarArea.z, 0.001), 0.4, 1.0);
}
// Whether the car, or its soft outline (within CAR_FRINGE, in UV across the image), is at `uv` in the picture.
const float CAR_FRINGE = 0.02;
float carNear(vec2 uv) {
  vec2 x = vec2(CAR_FRINGE, 0.0);
  vec2 y = vec2(0.0, CAR_FRINGE / TALL);
  float m = max(carMask(uv + x, texture2D(uDepth, uv + x).r), carMask(uv - x, texture2D(uDepth, uv - x).r));
  m = max(m, max(carMask(uv + y, texture2D(uDepth, uv + y).r), carMask(uv - y, texture2D(uDepth, uv - y).r)));
  return max(m, carMask(uv, texture2D(uDepth, uv).r));
}
// The point of the still car that its pose brings to `base`.
vec2 carPoint(vec2 base, vec2 k, float size) {
  vec2 c = uCarArea.xy - k * (CAR_DEPTH - uFocusDepth);
  vec2 d = rotate((base - c - uCar.xy) * vec2(1.0, TALL), -uCar.z) / (size * (1.0 + uCar.w));
  return c + d * vec2(1.0, 1.0 / TALL);
}
// Paints in the city's own colours, each a pair like a chameleon paint: `sky` = 1 on what faces up,
// 0 low down, where the streets' light is.
vec3 carTint(float i, float sky) {
  if (i < 1.5) return mix(vec3(1.0, 0.2, 0.5), vec3(1.0, 0.62, 0.3), sky);    // sunset
  if (i < 2.5) return mix(vec3(1.0, 0.08, 0.75), vec3(0.5, 0.2, 1.0), sky);   // neon magenta
  if (i < 3.5) return mix(vec3(0.1, 0.85, 1.0), vec3(0.12, 0.35, 1.0), sky);  // ice cyan
  return mix(vec3(0.5, 0.16, 0.95), vec3(0.14, 0.12, 0.7), sky);              // midnight violet
}
// Only the bare metal takes the paint: the grey part of a pixel. What's colourful in it is the city
// mirrored in the car, and stays.
vec3 carPainted(vec3 color, float i, float sky) {
  if (i < 0.5) return color;
  float grey = min(color.r, min(color.g, color.b));
  vec3 metal = carTint(i, sky) * grey * 1.9 + vec3(0.6) * grey * grey * grey;
  return color - grey + mix(vec3(grey), metal, 0.85);
}
// The car's own colours: its paint, then its lights as bright as the engine makes them.
vec3 carSurface(vec3 color, vec2 uv) {
  float peak = max(color.g, color.b);
  float light = smoothstep(0.12, 0.4, min(color.g, color.b) - color.r) * smoothstep(0.45, 0.8, peak);
  // The new colour washes over it in the direction of the swipe, a bright crest in front.
  float q = 0.5 + 0.5 * uPaint.w * (uv.x - uCarArea.x) / max(uCarArea.z, 0.001) + 0.6 * (uv.y - uCarArea.y);
  float front = uPaint.z * 1.5 - 0.25;
  float fresh = 1.0 - smoothstep(front - 0.05, front + 0.05, q);
  // The two tones slide over the body as it turns.
  float sky = 0.5 + 0.8 * (uv.y - uCarArea.y) / max(uCarArea.w, 0.001) + 0.35 * (uv.x - uCarArea.x) / max(uCarArea.z, 0.001) + 0.45 * uOffset.x;
  sky = smoothstep(0.0, 1.0, sky);
  vec3 painted = mix(carPainted(color, uPaint.x, sky), carPainted(color, uPaint.y, sky), fresh);
  float crest = exp(-(q - front) * (q - front) * 500.0) * step(0.001, uPaint.z) * step(uPaint.z, 0.999);
  vec3 glow = uPaint.y < 0.5 ? vec3(1.0, 0.6, 1.0) : carTint(uPaint.y, sky);
  painted += glow * crest * (0.25 + dot(color, vec3(0.6)));
  color = mix(painted, color, light);
  vec2 h1 = (uv - uCarLights[3]) * vec2(1.0, TALL);
  vec2 h2 = (uv - uCarLights[4]) * vec2(1.0, TALL);
  float level = min(dot(h1, h1), dot(h2, h2)) < 0.017 ? uDrive.y : uDrive.x;
  color *= 1.0 - 0.85 * light * max(-level, 0.0);
  color += (color * 0.5 + vec3(0.35) * (uDrive.z + uDrive.w)) * light * max(level, 0.0);
  return color * (1.0 - 0.25 * max(-uDrive.x, 0.0)); // asleep: its lights don't fall on it either
}
// Light around the lamps: thrusters blow a jet downwards, headlights flare sideways.
vec3 carGlow(vec2 p, vec2 k) {
  vec3 sum = vec3(0.0);
  float hot = clamp(uDrive.z + uDrive.w, 0.0, 1.0);
  float breath = 0.22 * (0.5 + 0.5 * sin(uTime * 1.8)) * (1.0 - max(-uDrive.x, 0.0));
  float thrust = breath + max(uDrive.x, 0.0) * 0.7 + hot * 1.1;
  float beam = max(uDrive.y, 0.0) + 0.6 * hot;
  for (int i = 0; i < 5; i++) {
    vec2 at = uCarLights[i];
    vec2 d = (p + k * (texture2D(uDepth, at).r - uFocusDepth) - at) * vec2(1.0, TALL);
    float d2 = dot(d, d);
    if (i < 3) {
      float reach = 0.05 + 0.13 * clamp(thrust, 0.0, 1.5);
      float width = 0.045 * (1.0 + 2.0 * max(-d.y, 0.0));
      float flutter = 0.85 + 0.15 * sin(uTime * 37.0 + float(i) * 2.0 + d.y * 60.0);
      float jet = (1.0 - smoothstep(-0.01, 0.01, d.y)) * exp(min(d.y, 0.0) / reach) * exp(-d.x * d.x / (width * width));
      sum += mix(vec3(0.1, 0.65, 1.0), vec3(0.75, 0.92, 1.0), hot) * (exp(-d2 * 160.0) * 0.55 + jet * 0.8 * flutter) * thrust;
    } else {
      sum += vec3(0.45, 0.9, 1.0) * (exp(-d2 * 130.0) * 0.45 + exp(-abs(d.y) * 130.0 - abs(d.x) * 7.0) * 0.6) * beam;
    }
  }
  return sum;
}

// ---- Boost (uDrive.z, uDrive.w) ----
// Held, the city's lights start to stretch away from the car; let go, they rush past.
float boostRush() {
  float t = 1.0 - uDrive.w;
  float rush = uDrive.w > 0.0 ? smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.2, 0.85, t)) : 0.0;
  return max(rush, 0.3 * uDrive.z * uDrive.z);
}
// The background (bg.webp has no car in it) blurred along the lines out of the car's middle.
vec3 boostBlur(vec2 uv, float rush) {
  vec2 d = (uv - uCarArea.xy) * 0.3 * rush;
  float grain = hash(uv * 731.0);
  vec3 sum = vec3(0.0);
  vec3 top = vec3(0.0);
  for (int i = 0; i < 10; i++) {
    vec3 c = texture2D(uBg, mirrorUv(uv - d * (float(i) + grain) / 10.0)).rgb;
    sum += c;
    top = max(top, c);
  }
  return mix(sum / 10.0, top, 0.22); // lights leave streaks, like a long exposure
}
vec3 boostLight(vec2 uv, float rush) {
  vec2 d = (uv - uCarArea.xy) * vec2(1.0, TALL);
  float r = length(d);
  // Streaks of light flying outwards.
  float a = atan(d.y, d.x);
  float streak = pow(noise(vec2(a * 34.0, log(max(r, 0.01)) * 2.5 - uTime * 7.0)), 7.0) * smoothstep(0.15, 0.6, r);
  vec3 sum = mix(vec3(0.3, 0.85, 1.0), vec3(1.0, 0.4, 0.95), noise(vec2(a * 9.0, 3.0))) * streak * 1.7 * rush;
  // A ring of energy when it lets go.
  if (uDrive.w > 0.0) {
    float t = 1.0 - uDrive.w;
    float e = length(d * vec2(1.0, 1.5)) - (0.1 + 1.6 * (1.0 - exp(-4.0 * t)));
    sum += vec3(0.45, 0.85, 1.0) * (exp(-e * e * 1600.0) + 0.35 * exp(-e * e * 90.0)) * pow(uDrive.w, 3.0);
  }
  return sum;
}

// ---- Power (uPower) ----
// Held: every light in uPowerArea surges. Then an outage: all of them die, and come back
// district by district, stuttering as they catch. `own` = light that isn't the city's (a burning
// lantern's), which stays as it is. Returns the colour, and in a how lit it is here.
vec4 cityPower(vec3 color, vec2 uv, float depth, float neon, float luma, float own) {
  // The area's top fades out over a long way, so the horizon keeps the sky's light; towers that
  // stand up into it (nearer than the sky) lose their power with the rest.
  float inTop = smoothstep(0.0, 0.3, (uPowerArea.w - uv.y) / max(uPowerArea.w - uPowerArea.y, 0.001));
  float area = softArea(uv, uPowerArea, 0.04) * max(inTop, smoothstep(0.01, 0.03, depth)) * (1.0 - own);
  vec3 around = texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb;
  float charge = uPower.x * area;
  float hum = 0.85 + 0.15 * sin(uTime * (18.0 + 30.0 * uPower.x) + depth * 20.0);
  float lights = max(neon, smoothstep(0.45, 0.85, luma));
  color += (color * lights * 1.0 + around * around * 0.35) * charge * hum;
  if (uPower.y <= 0.0) return vec4(color, 1.0);
  float t = 1.0 - uPower.y; // 0 = lights out, 1 = all back
  // When this spot comes back: far districts first, in patches.
  float patchy = 0.65 * noise(vec2(uv.x * 7.0, uv.y * 12.0) + 40.0) + 0.35 * noise(vec2(uv.x * 19.0, uv.y * 30.0));
  // What's near (a person, the ground they stand on) is lit by the city: it comes back last, all at once.
  float close = smoothstep(0.3, 0.4, depth);
  patchy = mix(patchy, 0.6, close);
  float at = 0.2 + 0.4 * patchy + 0.3 * smoothstep(0.0, 0.5, depth);
  float on = smoothstep(at, at + mix(0.05, 0.2, close), t);
  on *= 1.0 - 0.6 * (1.0 - close) * (1.0 - smoothstep(at + 0.03, at + 0.12, t)) * smoothstep(0.35, 0.65, noise(vec2(uTime * 14.0, patchy * 6.0)));
  on = mix(1.0, on, area);
  // Without power only moonlight is left: bright things lose the most.
  vec3 dark = vec3(0.3, 0.38, 0.7) * luma / (1.0 + 2.5 * luma) * 1.3;
  color = mix(dark, color, on);
  // Lights that just came back burn a little brighter.
  color += color * lights * on * (1.0 - smoothstep(at + 0.03, at + 0.2, t)) * area * 0.8;
  return vec4(color, on);
}

// ---- Drone (uDrone) ----
// Comes when the sky is tapped, sweeps its searchlight over the city and leaves. Its flight is
// worked out in lib/interact.ts. It's at DRONE_DEPTH: in front of the city, behind near objects.
const float DRONE_DEPTH = 0.3;
const float DRONE_SIZE = 0.065; // half its span, in UV across the image
vec3 drawDrone(vec3 color, vec2 p, float depth) {
  float visible = 1.0 - smoothstep(DRONE_DEPTH, DRONE_DEPTH + 0.05, depth);
  vec2 q = (p - uDrone.xy) * vec2(1.0, TALL) / DRONE_SIZE;
  // Searchlight: a cone from its belly that swings from side to side.
  vec2 b = rotate(q + vec2(0.0, 0.2), -0.38 * sin(uTime * 1.7));
  float down = max(-b.y, 0.0);
  float width = 0.07 + 0.3 * down;
  float cone = (1.0 - smoothstep(width * 0.55, width, abs(b.x))) * smoothstep(0.0, 0.15, down) * exp(-down * 0.22) * (1.0 - smoothstep(7.0, 9.0, down));
  cone *= uDrone.z * visible * (0.85 + 0.15 * sin(down * 9.0 - uTime * 9.0));
  color += color * cone * 0.8 + vec3(0.35, 0.85, 1.0) * cone * 0.24;
  if (max(abs(q.x), abs(q.y)) > 1.8) return color;
  vec2 d = rotate(q, -(uDrone.w - 1.0));
  vec2 s = vec2(abs(d.x), d.y); // it's symmetric
  const float AA = 0.05;
  float body = 1.0 - smoothstep(1.0 - AA * 3.0, 1.0 + AA * 3.0, length(d / vec2(0.36, 0.2)));
  float arm = (1.0 - smoothstep(0.03, 0.03 + AA, abs(s.y - 0.12 * s.x))) * (1.0 - step(0.8, s.x));
  float motor = (1.0 - smoothstep(0.06, 0.06 + AA, abs(s.x - 0.78))) * (1.0 - smoothstep(0.09, 0.09 + AA, abs(s.y - 0.13)));
  float rotor = 1.0 - smoothstep(0.7, 1.0, length((s - vec2(0.78, 0.25)) / vec2(0.42, 0.05)));
  float solid = max(max(body, arm), motor) * visible;
  float rim = body * smoothstep(0.0, 0.16, d.y); // the sky's light on its back
  color = mix(color, vec3(0.03, 0.03, 0.07) + vec3(0.45, 0.2, 0.6) * rim, solid);
  color = mix(color, vec3(0.6, 0.65, 0.85), rotor * (0.3 + 0.1 * sin(uTime * 60.0)) * visible);
  // A cyan eye, and navigation lights that blink.
  vec2 eye = d - vec2(0.0, -0.05);
  float blink = step(fract(uTime * 1.4), 0.25);
  vec2 nav = s - vec2(0.78, 0.0);
  vec3 lamp = d.x < 0.0 ? vec3(1.0, 0.2, 0.35) : vec3(0.3, 1.0, 0.6);
  color += (vec3(0.3, 0.95, 1.0) * (exp(-dot(eye, eye) * 160.0) * 1.6 + exp(-dot(eye, eye) * 12.0) * 0.4)
          + lamp * (exp(-dot(nav, nav) * 250.0) * 1.5 + exp(-dot(nav, nav) * 30.0) * 0.4) * (0.25 + 0.75 * blink)) * visible;
  return color;
}

// ---- Fireworks (uFireworks, uBursts) ----
// A shell rises for FW_RISE seconds, bursts, and its sparks fly out, slow down, fall and fade
// over FW_LIFE. Each of the three shells of sparks is split into sectors with one spark in each,
// so a burst costs three sparks per pixel however many it has. They're in the far sky
// (FIREWORK_DEPTH in lib/interact.ts): everything else hides them.
const float FW_RISE = 0.7;
const float FW_LIFE = 2.4;
const float FW_DEPTH = 0.02;
const float FW_RADIUS = 0.2; // of a burst of size 1, in UV across the image

vec3 fireworkTint(float h) {
  if (h < 0.3) return vec3(1.0, 0.72, 0.28);  // gold
  if (h < 0.5) return vec3(1.0, 0.28, 0.25);  // red
  if (h < 0.68) return vec3(0.35, 1.0, 0.5);  // green
  if (h < 0.86) return vec3(0.4, 0.6, 1.0);   // blue
  return vec3(1.0, 0.45, 0.9);                // pink
}

// One firework seen from `p` (from its centre, in UV across the image). Returns its light, and in
// a how much it lights up the scene.
vec4 firework(vec2 p, float age, float size, float seed) {
  float d2 = dot(p, p);
  vec3 tint = fireworkTint(hash(vec2(seed, 2.7)));
  if (age < 0.0) {
    // Held: a crackling spark that grows.
    float g = -age;
    float crackle = 0.75 + 0.25 * sin(uTime * 47.0) * sin(uTime * 31.0);
    return vec4(vec3(1.0, 0.85, 0.55) * (exp(-d2 * 12000.0 / (0.3 + g)) * 1.6 + exp(-d2 * 1100.0 / (0.2 + g)) * 0.6) * crackle, 0.1 * g);
  }
  if (age < FW_RISE) {
    float left = 1.0 - age / FW_RISE;
    vec2 d = p - vec2(0.004 * sin(age * 40.0), -0.4 * left * left);
    float tail = step(d.y, 0.0) * exp(d.y * 28.0) * exp(-d.x * d.x * 160000.0);
    return vec4(vec3(1.0, 0.8, 0.5) * (exp(-dot(d, d) * 90000.0) + tail * 0.6), 0.0);
  }
  float t = (age - FW_RISE) / FW_LIFE;
  if (t >= 1.0) return vec4(0.0);
  float radius = FW_RADIUS * size;
  float flash = exp(-t * 14.0);
  float fade = pow(1.0 - t, 1.4);
  vec3 sum = tint * exp(-d2 / (radius * radius * 0.5)) * (0.45 * flash + 0.07 * fade);
  sum += vec3(1.0, 0.95, 0.85) * exp(-d2 / (radius * radius * 0.012)) * flash * 1.5;
  if (d2 < radius * radius * 1.7) {
    p.y += 0.22 * radius * t * t; // the sparks fall
    float r = length(p);
    float turn = atan(p.y, p.x) / 6.28318;
    float spread = radius * (1.0 - exp(-5.0 * t));
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float n = 16.0 + 7.0 * fi;
      float s = fract(turn + hash(vec2(seed, fi + 5.0))) * n;
      float id = floor(s);
      float h = hash(vec2(id, seed + fi * 3.1));
      float across = (fract(s) - 0.5 - (h - 0.5) * 0.4) / n * 6.28318 * r;
      float at = spread * (0.5 + 0.2 * fi + 0.12 * hash(vec2(id + 40.0, seed + fi)));
      float along = r - at; // + = outside the spark
      float w = 0.0042 * (0.6 + 0.4 * size) * (1.0 - 0.4 * t);
      float spark = exp(-(across * across + along * along) / (w * w)) * 1.6;
      float tail = step(along, 0.0) * exp(along / (0.03 + 0.3 * at * (1.0 - t))) * exp(-across * across / (w * w * 0.3)) * 0.65;
      // Towards the end the sparks crackle.
      float crackle = mix(1.0, step(0.45, hash(vec2(id + fi * 50.0, floor(age * 15.0)))) * 1.5, smoothstep(0.45, 0.75, t));
      vec3 c = mix(tint, fireworkTint(hash(vec2(seed, 8.1))), step(1.5, fi)); // the outer shell in a second colour
      sum += (mix(c, vec3(1.0), 0.35 * spark) * spark + c * tail) * fade * crackle;
    }
  }
  return vec4(sum, (0.5 * flash + 0.12 * fade) * min(size, 1.5));
}

// All of them: three launch spots taking turns by themselves (at uFireworks), and the touches'.
vec4 allFireworks(vec2 p) {
  vec4 sum = vec4(0.0);
  if (uFireworks > 0.0) {
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float cycle = uTime / 4.3 + fi * 0.37;
      float shot = floor(cycle);
      float h = hash(vec2(shot, fi + 0.7));
      vec2 at = vec2(0.25 + 0.5 * h, 0.7 + 0.2 * hash(vec2(shot, fi + 3.9)));
      float age = fract(cycle) * 4.3 - 0.6 * hash(vec2(shot, fi + 6.1));
      if (age > 0.0) sum += firework((p - at) * vec2(1.0, TALL), age, 0.65 + 0.6 * hash(vec2(shot, fi + 9.2)), h * 10.0 + fi) * uFireworks;
    }
  }
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    if (b.w > 0.0) sum += firework((p - b.xy) * vec2(1.0, TALL), b.z, b.w, fract(b.x * 7.3 + b.y * 3.7) * 10.0);
  }
  if (uCountdown > 0.0) {
    // A long hold sends up more, one after another.
    vec4 best = vec4(0.0);
    for (int i = 0; i < 4; i++) if (uBursts[i].z >= FW_RISE && uBursts[i].w > best.w) best = uBursts[i];
    float power = smoothstep(1.2, 1.9, best.w) * uCountdown;
    for (int i = 0; i < 3; i++) {
      if (power <= 0.0) break;
      float fi = float(i);
      float seed = fract(best.x * 9.1 + best.y * 5.3 + fi * 0.37);
      float late = 0.2 + 0.27 * fi;
      float a = best.z - FW_RISE - late;
      a = a < 0.0 ? FW_RISE + a : FW_RISE + a * FW_LIFE / (FW_LIFE - late); // done when the touch's own is
      vec2 at = vec2(0.2 + 0.3 * fi + 0.12 * (seed - 0.5), 0.68 + 0.18 * fract(seed * 5.7));
      if (a > 0.0) sum += firework((p - at) * vec2(1.0, TALL), a, 0.9 + 0.4 * seed, seed * 10.0) * power;
    }
  }
  return sum;
}

// ---- Touch channels (uBursts, uWipe, uTouch) ----
// How far a burst is, 0..1. Below 0: still held, or not gone off yet.
float burstTime(vec4 b) {
  return (b.z - uBurstRiseSec) / max(uBurstLifeSec, 0.001);
}
// Bursts happen on their layer: what's nearer hides them.
float burstOpen(float depth) {
  return 1.0 - smoothstep(uBurstDepth + 0.04, uBurstDepth + 0.14, depth);
}

// Whether a touch is on the moon at uFlareAt. Wide: the bursts' layer slides over the moon with the tilt.
bool onMoon(vec2 at) {
  return length((at - uFlareAt) * vec2(1.0, TALL)) < 0.15;
}

// Rings on water and bent light: vec3(shift in UV, how much the water catches the light). `p` = the
// point on the bursts' layer.
vec3 burstShift(vec2 p, float depth) {
  vec3 sum = vec3(0.0);
  float wet = mix(1.0, smoothstep(0.02, 0.1, depth), step(0.3, uTapRippleFlat)) * uTapRipple;
  float open = burstOpen(depth) * uGravity;
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    float t = burstTime(b);
    if (b.w <= 0.0 || t <= 0.0 || t >= 1.0) continue;
    if (uMoonGlow > 0.0 && onMoon(b.xy)) continue; // that tap wasn't on the water
    vec2 d = (p - b.xy) * vec2(1.0, TALL);
    if (wet > 0.0) {
      vec2 e = d * vec2(1.0, 1.0 / mix(1.0, 0.3, uTapRippleFlat));
      float r = length(e);
      float x = r - 0.7 * t; // + = the ring isn't here yet
      float envelope = x > 0.0 ? exp(-x * x * 1400.0) : exp(x * 8.0);
      float wave = cos(x * 60.0) * envelope * (1.0 - t) * (1.0 - t) * smoothstep(0.0, 0.03, t) * min(b.w, 1.4) * wet;
      sum += vec3(e / max(r, 0.001) * vec2(0.02, 0.02 / TALL), 1.3) * wave;
    }
    if (open > 0.0) {
      float r = length(d);
      float x = r - 0.55 * t * (0.7 + 0.3 * b.w);
      float pull = exp(-x * x * 160.0) * (1.0 - t) * (1.0 - t) * smoothstep(0.0, 0.05, t) * smoothstep(0.0, 0.05, r);
      sum.xy -= d / max(r, 0.001) * vec2(1.0, 1.0 / TALL) * pull * 0.045 * open;
    }
  }
  return sum;
}

// Water dragged along by the finger, with small waves around it. Same result as burstShift.
vec3 touchWake(vec2 p) {
  vec2 d = (p - uTouch.xy) * vec2(1.0, TALL);
  float r = length(d);
  float wave = sin(r * 95.0 - uTouch.w * 13.0) * exp(-r * 11.0) * smoothstep(0.0, 0.03, r);
  vec2 drag = clamp(uTouchVel, -1.5, 1.5) * exp(-r * r * 90.0) * 0.022;
  return vec3(d / max(r, 0.001) * vec2(1.0, 1.0 / TALL) * wave * 0.009 - drag, wave * 0.7) * uTouch.z * uWake;
}

// Where bit `fi` of a burst is, from its centre: thrown out, slowed by the air, then sinking.
vec2 scatter(float fi, float seed, float t, float size, float sink) {
  float turn = (fi + hash(vec2(fi, seed))) * 0.5236; // twelve of them, all the way round
  float reach = 0.17 * size * (0.35 + 0.65 * hash(vec2(seed, fi + 9.0))) * (1.0 - exp(-4.5 * t));
  vec2 at = vec2(cos(turn), sin(turn) + 0.25) * reach;
  at.x += 0.016 * sin(t * 9.0 + fi * 2.4) * t;
  at.y -= sink * t * t;
  return at;
}

// Puffs of petals: their colour and alpha.
vec4 petalPuffs(vec2 p) {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    float t = burstTime(b);
    if (b.w <= 0.0 || t <= 0.0 || t >= 1.0) continue;
    vec2 d = (p - b.xy) * vec2(1.0, TALL);
    if (dot(d, d) > 0.3) continue;
    float seed = fract(b.x * 7.3 + b.y * 3.7) * 10.0;
    float fade = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.65, 1.0, t));
    for (int j = 0; j < 12; j++) {
      float fj = float(j);
      float h = hash(vec2(fj + 3.0, seed));
      vec2 f = rotate(d - scatter(fj, seed, t, b.w, 0.2), t * (3.0 + 5.0 * h) * sign(h - 0.5) + h * 20.0);
      float flip = abs(cos(t * (5.0 + 6.0 * h) + h * 9.0));
      // The same petal as in petalLayer.
      vec2 e = f / (vec2(0.0125 * (0.25 + 0.75 * flip), 0.0165) * (0.7 + 0.5 * h));
      float alpha = (1.0 - smoothstep(0.75, 1.0, length(e))) * smoothstep(0.15, 0.35, length(e - vec2(0.0, 0.95))) * fade;
      vec3 c = mix(vec3(1.0, 0.68, 0.8), vec3(1.0, 0.93, 0.96), h) * (0.75 + 0.35 * flip);
      sum.rgb = mix(sum.rgb, c, sum.a > 0.0 ? alpha : 1.0); // (no black fringe round the first one)
      sum.a = max(sum.a, alpha);
    }
  }
  return sum;
}

// Warm sparks, blinking as they go out: their light.
vec3 sparkBursts(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    float t = burstTime(b);
    if (b.w <= 0.0 || t <= 0.0 || t >= 1.0) continue;
    vec2 d = (p - b.xy) * vec2(1.0, TALL);
    float d2 = dot(d, d);
    if (d2 > 0.3) continue;
    float seed = fract(b.x * 7.3 + b.y * 3.7) * 10.0;
    sum += vec3(1.0, 0.7, 0.3) * exp(-d2 * 220.0) * exp(-t * 9.0) * 0.7;
    for (int j = 0; j < 12; j++) {
      float fj = float(j);
      float h = hash(vec2(fj + 3.0, seed));
      vec2 f = d - scatter(fj, seed, t, b.w, -0.05); // they float up
      float q = dot(f, f);
      float blink = 0.65 + 0.35 * sin(t * (22.0 + 20.0 * h) + h * 40.0);
      sum += mix(vec3(1.0, 0.62, 0.2), vec3(1.0, 0.88, 0.5), h) * (exp(-q * 26000.0) * 1.8 + exp(-q * 2600.0) * 0.5)
           * blink * (1.0 - t) * smoothstep(0.0, 0.03, t);
    }
  }
  return sum;
}

// Rings of light, cyan to magenta. `neon` = how much of a neon light the pixel is.
vec3 neonPulse(vec3 color, vec2 p, float neon) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    float t = burstTime(b);
    if (b.w <= 0.0 || t <= 0.0 || t >= 1.0) continue;
    vec2 d = (p - b.xy) * vec2(1.0, TALL);
    float x = length(d) - 0.9 * (1.0 - (1.0 - t) * (1.0 - t));
    float left = (1.0 - t) * min(b.w, 1.4);
    float ring = exp(-x * x * 1600.0) + 0.35 * step(x, 0.0) * exp(x * 16.0);
    float scan = 0.65 + 0.35 * sin(d.y * 520.0);
    vec3 tint = mix(vec3(0.15, 0.9, 1.0), vec3(1.0, 0.25, 0.9), clamp(0.5 + d.x * 1.6 + d.y, 0.0, 1.0));
    sum += tint * ring * scan * left * 0.75 + color * neon * exp(-x * x * 45.0) * left * 1.6;
  }
  return sum;
}

// The light of a gravity wave: its thin front, and stars twinkling where it started.
vec3 gravityLight(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    float t = burstTime(b);
    if (b.w <= 0.0 || t <= 0.0 || t >= 1.0) continue;
    vec2 d = (p - b.xy) * vec2(1.0, TALL);
    float r = length(d);
    float x = r - 0.55 * t * (0.7 + 0.3 * b.w);
    float left = (1.0 - t) * (1.0 - t);
    sum += vec3(0.45, 0.6, 1.0) * exp(-x * x * 1400.0) * left * 0.4;
    float star = exp(-r * r * 2500.0) + exp(-abs(d.x) * 60.0 - abs(d.y) * 900.0) + exp(-abs(d.y) * 60.0 - abs(d.x) * 900.0);
    sum += vec3(0.85, 0.9, 1.0) * star * exp(-t * 6.0) * min(b.w, 1.4);
  }
  return sum;
}

// Steam on the inside of a pane: a pale blur with tiny drops, its wiped edge beaded with water.
vec3 steamedGlass(vec3 color, vec2 uv, vec2 g, float depth) {
  float glass = softArea(g, uSteamArea, 0.04)
              * max(1.0 - smoothstep(uWipeDepth - 0.2, uWipeDepth - 0.1, depth), step(0.999, uWipeDepth));
  vec2 q = vec2(g.x, g.y * TALL);
  float cloud = 0.6 * noise(q * 7.0) + 0.4 * noise(q * 19.0);
  float beads = noise(q * 210.0);
  float wiped = texture2D(uWipe, g).r;
  float clear = smoothstep(0.2, 0.6, wiped + (0.7 * cloud + 0.3 * beads - 0.5) * 0.4 * smoothstep(0.0, 0.2, wiped));
  vec3 blurred = texture2D(uBlur, clamp(uv + (vec2(cloud, beads) - 0.5) * 0.02, 0.0, 1.0)).rgb;
  float pale = dot(blurred, vec3(0.299, 0.587, 0.114));
  vec3 steam = mix(blurred, vec3(pale), 0.25) * 0.9 + vec3(0.1, 0.11, 0.13) * (0.6 + 0.8 * cloud) + (beads - 0.5) * 0.05;
  color = mix(color, steam, min(uSteam * (0.82 + 0.18 * cloud), 1.0) * glass * (1.0 - clear));
  float rim = clear * (1.0 - clear) * 4.0;
  return color + (blurred + 0.12) * rim * glass * uSteam * (0.12 + 0.35 * smoothstep(0.6, 0.85, beads));
}

// Stardust where a finger passed. `m` = the point on the wiped layer.
vec3 dustTrail(vec2 uv, vec2 m) {
  float glow = texture2D(uWipe, m).r;
  if (glow <= 0.0) return vec3(0.0);
  vec2 q = vec2(m.x, m.y * TALL);
  vec2 cell = floor(q * 75.0);
  float h = hash(cell + 3.0);
  vec2 f = fract(q * 75.0) - 0.3 - 0.4 * vec2(h, hash(cell + 11.0));
  float star = step(0.6, h) * exp(-dot(f, f) * 60.0) * (0.5 + 0.5 * sin(uTime * (4.0 + 5.0 * h) + h * 50.0));
  // The scene's own colour, brightened, so it fits a warm platform as well as a nebula.
  vec3 around = texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb;
  vec3 tint = 0.35 + 0.65 * around / max(max(around.r, max(around.g, around.b)), 0.05);
  float mist = 0.6 + 0.4 * noise(q * 14.0 + uTime * 0.4);
  return tint * glow * glow * mist * 0.85 + (tint + 0.3) * star * glow * 1.6;
}

// A light held by the finger, a little in front of the picture: surfaces that face it light up most.
vec3 touchLight(vec3 color, vec2 uv, vec2 p) {
  vec2 d = (p - uTouch.xy) * vec2(1.0, TALL);
  float fall = exp(-dot(d, d) * 26.0) * uTouch.z * uTouchGlow;
  if (fall < 0.004) return color;
  vec2 dx = vec2(LIGHT_STEP, 0.0);
  vec2 dy = vec2(0.0, LIGHT_STEP / TALL);
  vec2 slope = vec2(texture2D(uDepth, uv + dx).r - texture2D(uDepth, uv - dx).r,
                    texture2D(uDepth, uv + dy).r - texture2D(uDepth, uv - dy).r) / (2.0 * LIGHT_STEP);
  // Rising towards the light = facing away from it.
  float facing = clamp(dot(clamp(slope, -LIGHT_MAX_SLOPE, LIGHT_MAX_SLOPE), d / max(length(d), 0.02)) * 0.22, -0.6, 1.0);
  vec3 tint = vec3(1.0, 0.82, 0.55);
  return color + (color * 1.5 + 0.05) * tint * fall * (1.0 + facing) + tint * exp(-dot(d, d) * 500.0) * fall * 0.35;
}

// ---- Glowing sea (uBioTrail, uMoonGlow, uWaveSurge) ----
const vec3 SEA_GLOW = vec3(0.08, 0.72, 1.0);

// Plankton that lights up where a finger stirred the water. `m` = the point on the wiped layer.
vec3 planktonTrail(vec3 color, vec2 m, float depth, float water) {
  vec2 q = vec2(m.x, m.y * TALL);
  // Slow swirls bend its edge as it fades.
  vec2 swirl = vec2(noise(q * 9.0 + uTime * 0.5), noise(q * 9.0 + 40.0 - uTime * 0.4)) - 0.5;
  float w = texture2D(uWipe, m + swirl * vec2(0.022, 0.022 / TALL)).r;
  if (w <= 0.0) return vec3(0.0);
  float wet = smoothstep(0.03, 0.1, depth) * mix(0.75, 1.0, water);
  // Fine threads drawn out along the water, on a soft glow; the water's own waves show through.
  vec2 flow = q + swirl * 0.09;
  float threads = 0.6 * noise(flow * vec2(13.0, 75.0) + vec2(uTime * 0.5, 0.0)) + 0.4 * noise(flow * vec2(31.0, 160.0) - vec2(uTime * 0.7, 0.0));
  float soft = w * w * (3.0 - 2.0 * w);
  float glow = soft * (0.5 + 1.3 * smoothstep(0.35, 0.75, threads)) * (0.65 + 0.9 * dot(color, vec3(0.299, 0.587, 0.114)));
  // Single glints, each blinking by itself.
  vec2 g = q * 60.0 + swirl * 3.0;
  vec2 cell = floor(g);
  float h = hash(cell + 5.0);
  vec2 f = fract(g) - 0.2 - 0.6 * vec2(hash(cell + 11.0), hash(cell + 19.0));
  float speck = step(0.6, h) * exp(-dot(f, f) * 110.0) * pow(0.5 + 0.5 * sin(uTime * (2.0 + 5.0 * h) + h * 90.0), 2.0);
  // Takes the red out of what's there, so it's blue on the moon's path too.
  vec3 lit = vec3(0.03, 0.62, 1.0) * glow + vec3(0.25, 0.4, 0.3) * glow * smoothstep(0.55, 0.85, threads)
           - color * vec3(0.75, 0.2, 0.0) * soft + vec3(0.6, 0.97, 1.0) * speck * w * 1.8;
  // Brightest right behind the finger.
  return (lit + vec3(0.12, 0.35, 0.35) * smoothstep(0.88, 1.0, w) * (0.4 + threads)) * wet;
}

// Where `uv` is along the wave, going round its hollow: 0 = the foot, 1 = the tip of the lip.
float alongWave(vec2 uv) {
  vec2 d = (uv - uCurlAt) * vec2(1.0, TALL);
  float a = atan(d.y, d.x);
  if (a < 0.0) a += 6.28318;
  return (5.1 - a) / 4.9;
}
// Light in the wave up to `front` of its length, `amount` strong, with a bright edge `edge` strong.
// a = how much of the light is here, 0..1, for dimming the rest.
vec4 waveLight(vec3 color, vec2 uv, float depth, float water, float front, float amount, float edge) {
  float p = alongWave(uv);
  vec2 d = (uv - uCurlAt) * vec2(1.0, TALL);
  float body = smoothstep(0.03, 0.12, depth) * smoothstep(-0.1, 0.06, p) * (1.0 - smoothstep(0.42, 0.72, length(d)));
  float x = p - front + 0.12 * (noise(vec2(length(d) * 22.0, p * 5.0)) - 0.5); // an uneven front
  float lit = (1.0 - smoothstep(-0.1, 0.0, x)) * amount;
  float rim = exp(-x * x * 260.0) * edge;
  // Streaks of light running with the water, along the wave.
  float flow = noise(vec2(length(d) * 38.0, p * 9.0 - uTime * 2.2));
  float glow = lit * (0.55 + 0.9 * flow) + rim;
  // Foam that's white already takes less.
  float room = 1.0 - 0.7 * smoothstep(0.5, 1.0, dot(color, vec3(0.299, 0.587, 0.114)));
  return vec4((color * 1.1 + SEA_GLOW * (0.07 + 0.3 * water)) * glow * room, 1.0 - smoothstep(-0.1, 0.0, x)) * body;
}

// How much of a full hold a burst is, 0..1: while it's held, and after. A tap is 0.
float surgePower(vec4 b) {
  float held = b.z < 0.0 ? (-b.z - 0.05) / 0.95 : (b.w - 0.7) / 1.3;
  return smoothstep(0.25, 1.0, held);
}

// Which way the swipe that ended at `at` went. The wiped trail is fresher the nearer it is to its end, so the
// freshest spot on a circle around that is where the finger came from. A tap has no trail: down to the left.
vec2 strokeWay(vec2 at) {
  vec2 sum = vec2(0.0);
  for (int i = 0; i < 12; i++) {
    float turn = float(i) * 0.5236;
    vec2 o = vec2(cos(turn), sin(turn));
    float w = texture2D(uWipe, at + o * 0.12 * vec2(1.0, 1.0 / TALL)).r;
    sum -= o * exp(20.0 * (w - 1.0)) * step(0.02, w);
  }
  float size = length(sum);
  return size > 0.0 ? sum / size : vec2(-0.6, -0.8);
}
vec2 swipeWay(vec2 at) {
  vec2 way = strokeWay(at);
  return normalize(vec2(way.x, min(way.y, -1.1))); // they fall, whichever way it went
}
// What each burst is, worked out once for all the effects here: x = how much of a full hold, y = 1 on the moon,
// z = 1 on the open sky, w = the depth where a dolphin would leap for it.
vec4 leapOf(vec4 b);
vec4 seaTouch[4];
vec4 starSwipe = vec4(0.0); // the last touch on the sky that wasn't a hold
vec2 starWay = vec2(0.0);
void sortTouches() {
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    float d = texture2D(uDepth, b.xy).r;
    seaTouch[i] = vec4(b.w > 0.0 ? surgePower(b) : 0.0, onMoon(b.xy) ? 1.0 : 0.0, step(1.0 - uHorizon, b.y) * step(d, 0.06), texture2D(uDepth, leapOf(b).xy).r);
    if (b.w > 0.0 && b.z >= 0.0 && seaTouch[i].x + seaTouch[i].y <= 0.0 && seaTouch[i].z > 0.5 && (starSwipe.w <= 0.0 || b.z < starSwipe.z)) starSwipe = b;
  }
  if (uStarRain > 0.0) starWay = swipeWay(starSwipe.xy);
}

// Spray thrown off the lip, `a` seconds after letting go. `p` = the point on the lip's layer.
vec3 waveSpray(vec2 p, float a, float power, float seed) {
  vec2 d = (p - uCrestAt) * vec2(1.0, TALL);
  if (abs(d.x) > 0.75 || abs(d.y) > 0.75) return vec3(0.0);
  vec3 sum = vec3(0.0);
  float fade = smoothstep(0.0, 0.06, a) * (1.0 - smoothstep(1.3, 2.3, a));
  for (int i = 0; i < 36; i++) {
    float fi = float(i);
    float h = hash(vec2(fi + 2.0, seed));
    float h2 = hash(vec2(seed, fi + 13.0));
    float h3 = hash(vec2(fi * 1.7 + 29.0, seed + 5.0));
    float back = h * h; // most from the tip, some from the ridge behind it
    float t = max(a - 0.3 * back, 0.0);
    vec2 from = vec2(-0.36 * back - 0.02 * h2, 0.42 * back - 0.2 * back * back);
    float aim = 0.15 + 1.5 * h2; // from nearly flat to straight up
    vec2 v = vec2(cos(aim), sin(aim)) * (0.22 + 0.6 * h3) * (0.55 + 0.45 * power);
    float slow = (1.0 - exp(-1.9 * t)) / 1.9;
    vec2 at = from + v * slow - vec2(0.0, 0.2 * t * t);
    vec2 f = d - at;
    vec2 dir = normalize(v * exp(-1.9 * t) - vec2(0.0, 0.4 * t + 0.001));
    float along = dot(f, dir);
    float r2 = (along * along * 0.3 + pow(dot(f, vec2(-dir.y, dir.x)), 2.0)) / (0.18 + 1.1 * h * h3); // stretched as it flies
    float blink = 0.75 + 0.25 * sin(a * (14.0 + 12.0 * h) + h * 40.0);
    sum += (mix(SEA_GLOW, vec3(0.75, 0.97, 1.0), exp(-r2 * 24000.0)) * (exp(-r2 * 24000.0) * 1.7 + exp(-r2 * 1900.0) * 0.32)) * blink * smoothstep(0.0, 0.03, t);
  }
  // Fine mist blown off with it.
  vec2 c = d - vec2(0.2, 0.1) * (1.0 - exp(-1.6 * a)) + vec2(0.0, 0.05 * a * a);
  float wide = 0.05 + 0.16 * a;
  float puff = exp(-dot(c, c) / (wide * wide)) * exp(-a * 1.7);
  sum += SEA_GLOW * puff * (0.25 + 0.9 * noise(d * 17.0 - vec2(a * 3.0, 0.0)) * noise(d * 41.0 - vec2(a * 4.0, a))) * 1.1;
  return sum * fade * power;
}

// Holding and letting go. `p` = the point on the lip's layer. Only the strongest touch counts: a loop over
// all four around the light and the spray made the shader five times slower to compile.
vec3 waveSurge(vec3 color, vec2 uv, vec2 p, float depth, float water) {
  vec4 b = vec4(0.0);
  float best = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 c = uBursts[i];
    float now = seaTouch[i].x * (1.0 - seaTouch[i].y * step(0.001, uBloodMoon)) * exp(-1.2 * max(c.z - uBurstRiseSec, 0.0));
    if (now > best) {
      best = now;
      b = c;
    }
  }
  if (best <= 0.0) return vec3(0.0);
  float power = surgePower(b);
  float held = step(b.z, 0.0);
  float a = max(b.z - uBurstRiseSec, 0.0); // since letting go
  float end = 1.0 - smoothstep(2.2, 3.0, a);
  // Held: it fills from the foot, trembling. Let go: what's in it shoots up into the tip.
  float front = mix(1.1 * power, 1.25, smoothstep(0.0, 0.22, a));
  float amount = power * (0.8 + 0.6 * smoothstep(0.0, 0.15, a)) * exp(-1.9 * a) * (1.0 + 0.12 * power * held * sin(uTime * 23.0));
  vec4 fill = waveLight(color, uv, depth, water, front, amount, 0.7 * power * exp(-4.0 * a)) * end;
  // The rest of the scene goes dark meanwhile: the wave draws its light in.
  vec3 sum = fill.rgb - color * 0.55 * power * (1.0 - fill.a) * exp(-3.0 * a) * end;
  if (a > 0.0) {
    vec2 tip = (p - uCrestAt) * vec2(1.0, TALL);
    sum += SEA_GLOW * exp(-dot(tip, tip) * 45.0) * smoothstep(0.05, 0.2, a) * exp(-5.0 * a) * power * 1.6;
    sum += waveSpray(p, a - 0.1, power, fract(b.x * 7.3 + b.y * 3.7) * 10.0) * end * (1.0 - smoothstep(0.5, 0.7, depth));
  }
  return sum;
}

// A tap on the moon. `p` = the point on the farthest layer, where the moon is.
vec3 moonFlare(vec3 color, vec2 uv, vec2 p, float depth, float water, float luma) {
  vec4 tap = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    if (b.w > 0.0 && b.z >= 0.0 && seaTouch[i].y > 0.5 && seaTouch[i].x * uBloodMoon <= 0.0 && (tap.w <= 0.0 || b.z < tap.z)) tap = b;
  }
  float a = tap.z - uBurstRiseSec;
  if (tap.w <= 0.0 || a <= 0.0) return vec3(0.0);
  float end = 1.0 - smoothstep(2.1, 3.0, a);
  float flare = smoothstep(0.0, 0.22, a) * (0.45 + 0.55 * exp(-2.2 * max(a - 0.22, 0.0))) * end;
  vec2 d = (p - uFlareAt) * vec2(1.0, TALL);
  float r = length(d);
  float sky = 1.0 - smoothstep(0.02, 0.1, depth);
  const vec3 MOON = vec3(0.78, 0.84, 1.0);
  // The moon, its halo, and a ring of light running outwards.
  float ring = r - 0.07 - 0.55 * a;
  vec3 sum = (color * 0.55 * (1.0 - smoothstep(0.066, 0.076, r))
           + MOON * (0.55 * exp(-max(r - 0.068, 0.0) * 17.0) * smoothstep(0.05, 0.075, r) + 0.12 * exp(-r * 4.0))) * flare * sky;
  sum += MOON * exp(-ring * ring * 900.0) * 0.16 * exp(-2.2 * a) * sky;

  // Its path on the water: lit from the horizon down towards the viewer.
  float down = (uFlareAt.y - uv.y) * TALL;
  float reach = 1.0 - smoothstep(-0.12, 0.0, down - 0.1 - 1.1 * max(a - 0.12, 0.0));
  float across = (uv.x - uFlareAt.x) / (0.07 + 0.16 * max(down, 0.0));
  float glitter = smoothstep(0.42, 0.78, noise(vec2(uv.x * 42.0, uv.y * 260.0 / (0.5 + 2.0 * max(down, 0.0))) + vec2(uTime * 0.8, uTime * 2.4)));
  float path = exp(-across * across) * reach * step(0.0, down) * smoothstep(0.015, 0.05, depth) * flare;
  sum += (color * (0.5 + 1.3 * smoothstep(0.25, 0.7, luma)) + MOON * glitter * 0.6 * (1.0 - smoothstep(0.2, 0.6, down))) * path;

  // Then the wave takes it up, from its foot to its tip.
  float up = max(a - 0.3, 0.0);
  vec4 climb = waveLight(color, uv, depth, water, -0.15 + 1.3 * smoothstep(0.0, 1.1, up), 0.75 * smoothstep(0.0, 0.3, up) * exp(-0.55 * up), 0.55 * (1.0 - smoothstep(1.0, 1.3, up)) * smoothstep(0.0, 0.2, up)) * end;
  // What it hasn't reached yet is darker, so the light is seen climbing.
  float shade = 0.4 * smoothstep(0.0, 0.3, a) * (1.0 - smoothstep(0.9, 1.5, a)) * smoothstep(0.05, 0.15, depth) * (1.0 - climb.a) * (1.0 - min(path, 1.0));
  return sum + climb.rgb - color * shade;
}

// ---- Dolphin (uDolphin) ----
// Must match SWIPED in lib/interact.ts: a smaller burst is the end of a swipe, not a tap.
const float TAPPED = 0.65;

// A leap: where it leaves the water (UV), half the dolphin's length (UV across), and which way it goes.
vec4 leapOf(vec4 b) {
  float top = 1.0 - uHorizon;
  vec2 from = clamp(b.xy, uLakeArea.xy, uLakeArea.zw); // the open water nearest to the tap
  float near = (top - from.y) / top; // bigger closer by
  float seed = fract(b.x * 7.3 + b.y * 3.7);
  return vec4(from, (0.078 + 0.16 * near) * (0.88 + 0.24 * seed), from.x < 0.5 * (uLakeArea.x + uLakeArea.z) ? 1.0 : -1.0);
}
float leapTime(float size) {
  return 1.0 + 1.6 * size;
}
// How far and how high it leaps, from its middle under water to its middle under water.
vec2 leapSpan(float size) {
  return vec2(0.1 + 1.7 * size, 0.11 + 1.9 * size);
}
// Its middle, from where it left the water (v scaled by TALL).
vec2 leapAt(vec4 leap, float u) {
  vec2 span = leapSpan(leap.z);
  return vec2(leap.w * span.x * u, span.y * 4.0 * u * (1.0 - u) - 0.8 * leap.z);
}

// How deep `q` is inside a dolphin, about, below 0 = outside. It faces +x, from its beak at 0.9 to its tail
// at -1.1, bent along its leap.
float dolphinShape(vec2 q, float kick) {
  float x = q.x;
  float h = q.y + 0.24 * x * x - kick * min(x + 0.2, 0.0);
  // Body: a slim tail stalk, a full chest, a round forehead, then the beak.
  float girth = 0.034 + 0.165 * smoothstep(-0.95, 0.12, x) * (1.0 - smoothstep(0.38, 0.86, x)) + 0.014 * smoothstep(0.5, 0.7, x);
  float beak = 0.03 * smoothstep(0.55, 0.8, x);
  float inside = min(girth - abs(h + beak), min(0.9 - x, x + 0.95));
  // Back fin, swept back.
  float u = (h - girth + 0.02) / 0.19;
  float fin = min(min(0.1 - 0.38 * u * u - x, x + 0.2 + 0.1 * u), min(u + 0.1, 1.0 - u) * 0.19);
  // Flipper.
  float w = (-h - girth + 0.04) / 0.26;
  float flipper = min(min(0.44 - 0.42 * w - x, x - 0.24 + 0.24 * w), min(w + 0.1, 1.0 - w) * 0.26);
  // Tail flukes.
  float v = abs(h) / 0.25;
  float fluke = min(min(-0.8 - 0.3 * v * v - x, x + 0.95 + 0.2 * v), (1.0 - v) * 0.25);
  // (outside, only the body counts: the fins' own edges run on past their tips)
  float fins = max(fin, max(flipper, fluke));
  return fins > -0.012 ? max(inside, fins) : inside;
}

vec3 dolphins(vec3 color, vec2 base, vec2 k, float depth) {
  // Taps in a row make a pod: each pixel draws the one it's nearest to.
  vec4 b = vec4(0.0);
  float best = 3.2;
  float layer = 0.0;
  vec2 mid = base + k * (uBurstDepth - uFocusDepth);
  for (int i = 0; i < 4; i++) {
    vec4 c = uBursts[i];
    float t = c.z - uBurstRiseSec;
    if (c.w > TAPPED && c.z >= 0.0 && t < 2.2 && seaTouch[i].x * uWaveSurge + seaTouch[i].y + seaTouch[i].z <= 0.0) {
      vec4 l = leapOf(c);
      float u = t / leapTime(l.z);
      vec2 d = (mid - l.xy) * vec2(1.0, TALL);
      vec2 foot = vec2(u < 0.5 ? 0.12 : 0.88, 0.0) * leapSpan(l.z) * l.w;
      float far = min(u < 1.0 ? length(d - leapAt(l, u)) : 9.0, length(d - foot)) / l.z;
      if (far < best) {
        best = far;
        b = c;
        layer = max(seaTouch[i].w, 0.04);
      }
    }
  }
  if (b.w <= 0.0) return color;

  vec4 leap = leapOf(b);
  float size = leap.z;
  float a = b.z - uBurstRiseSec;
  float u = a / leapTime(size);
  float open = (1.0 - smoothstep(layer + 0.12, layer + 0.2, depth)) * uDolphin; // nearer water hides it
  vec2 d = (base + k * (layer - uFocusDepth) - leap.xy) * vec2(1.0, TALL);
  vec2 span = leapSpan(size);

  // The dolphin, above the water line only.
  vec2 rel = d - leapAt(leap, min(u, 1.0));
  rel.x *= leap.w;
  vec2 q = rotate(rel, -atan(span.y * 4.0 * (1.0 - 2.0 * u), span.x) * 0.85) / size;
  float inside = dolphinShape(q, 0.2 * sin(a * 9.0));
  float line = 0.02 * size * sin(d.x * 70.0 / (1.0 + size) + uTime * 5.0);
  float air = smoothstep(-0.006, 0.012, d.y - line) * step(u, 1.0);
  float body = smoothstep(-0.012, 0.016, inside) * air * open;
  // Dark and wet against the sky, the moon on its back, the sea's glow on its belly and its edge.
  float back = q.y + 0.24 * q.x * q.x;
  float edge = 1.0 - smoothstep(0.0, 0.055, inside);
  float shine = noise(q * vec2(7.0, 26.0) + 3.0);
  vec3 skin = mix(vec3(0.1, 0.5, 0.68), vec3(0.03, 0.11, 0.26), smoothstep(-0.14, 0.07, back));
  skin += SEA_GLOW * (0.75 * edge + 0.3 * (1.0 - smoothstep(-0.17, -0.05, back)) + 0.35 * smoothstep(0.55, 0.85, shine));
  skin += vec3(0.75, 0.82, 1.0) * edge * smoothstep(0.02, 0.16, back) * 0.7;
  vec2 eye = q - vec2(0.62, -0.115);
  skin *= 1.0 - 0.9 * exp(-dot(eye, eye) * 2600.0);
  color = mix(color, skin, body);
  color += SEA_GLOW * exp(min(inside, 0.0) * 13.0) * (1.0 - smoothstep(-0.02, 0.01, inside)) * 0.38 * air * open;

  // Spray where it breaks the water, going up and going down. No rings.
  float up = step(u, 0.5);
  float since = up > 0.5 ? a - 0.06 : a - 0.86 * leapTime(size);
  if (since > 0.0) {
    vec2 s = (d - vec2(leap.w * span.x * mix(0.88, 0.12, up), 0.0)) / size;
    float fade = 1.0 - smoothstep(0.45, 0.85, since);
    vec3 spray = vec3(0.0);
    for (int i = 0; i < 14; i++) {
      float fi = float(i);
      float h = hash(vec2(fi + 4.0, b.x * 9.0 + up));
      float h2 = hash(vec2(b.y * 9.0 + up, fi + 8.0));
      vec2 v = vec2((h - 0.5) * 3.2, 1.6 + 3.0 * h2);
      vec2 f = s - v * since + vec2(0.0, 4.6 * since * since);
      float r2 = dot(f, f) / (0.35 + h * h2 * 2.0);
      spray += vec3(0.7, 0.96, 1.0) * exp(-r2 * 420.0) * 1.3 + SEA_GLOW * exp(-r2 * 45.0) * 0.3;
    }
    // A burst of glowing foam, soft and low.
    vec2 m = vec2(s.x / (0.5 + 0.9 * since), (s.y - 0.1) / (0.2 + 0.5 * since * (1.0 - since)));
    spray += (SEA_GLOW + 0.25) * exp(-dot(m, m) * 1.6) * (0.3 + 0.9 * noise(s * vec2(6.0, 11.0) - vec2(0.0, since * 7.0))) * exp(-since * 2.2);
    color += spray * fade * smoothstep(0.0, 0.05, since) * smoothstep(-0.35, 0.0, s.y) * open;
  }
  return color;
}

// ---- Rain of stars (uStarRain) ----
vec3 starRain(vec3 color, vec2 base, vec2 k, float depth) {
  vec4 b = starSwipe;
  float a = b.z - uBurstRiseSec;
  if (b.w <= 0.0 || a > 3.2) return vec3(0.0);
  vec2 way = starWay;
  float seed = fract(b.x * 7.3 + b.y * 3.7) * 10.0;
  vec2 p = (base - k * (uFocusDepth - 0.06)) * vec2(1.0, TALL);
  float open = 1.0 - smoothstep(0.17, 0.25, depth); // behind the wave
  float wet = smoothstep(0.03, 0.06, depth);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 20; i++) {
    float fi = float(i);
    float h = hash(vec2(fi + 1.0, seed));
    float h2 = hash(vec2(seed + 3.0, fi + 6.0));
    // Where and when it lands on the open sea.
    vec2 land = vec2(0.3 + 0.62 * fract(h + fi * 0.382), (1.0 - uHorizon - 0.008 - 0.09 * h2 * h2) * TALL);
    float left = 0.4 + 0.08 * fi + 0.16 * h - a;
    vec2 d = p - land;
    if (left > 0.0) {
      vec2 r = d + way * 1.1 * left;
      float behind = -dot(r, way);
      float across = dot(r, vec2(-way.y, way.x));
      float tail = step(0.0, behind) * exp(-behind * (5.0 + 6.0 * h)) * (exp(-across * across * 110000.0) + 0.3 * exp(-across * across * 9000.0));
      sum += (vec3(0.75, 0.88, 1.0) * tail + vec3(1.0) * exp(-dot(r, r) * 22000.0) + vec3(0.3, 0.55, 1.0) * exp(-dot(r, r) * 1400.0) * 0.6) * (0.6 + 0.6 * h2);
    } else {
      // The water lights up there: flat and wide, brightest on its crests.
      vec2 e = d * vec2(1.0, 4.5) / (0.6 + 0.9 * (1.0 - exp(3.0 * left)));
      float r2 = dot(e, e);
      float lit = exp(2.6 * left);
      sum += ((SEA_GLOW + color * 2.0) * exp(-r2 * 260.0) * wet + vec3(0.8, 0.97, 1.0) * exp(-r2 * 5000.0) * lit) * lit;
    }
  }
  return sum * open;
}

// ---- Blood moon (uBloodMoon) ----
// Holding the moon turns it red, then the scene around it, further the longer it's held.
vec3 bloodMoon(vec3 color, vec2 p, float depth) {
  float level = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    level = max(level, seaTouch[i].x * seaTouch[i].y * (1.0 - smoothstep(0.12, 1.0, burstTime(b))));
  }
  level *= uBloodMoon;
  if (level <= 0.0) return color;
  float r = length((p - uFlareAt) * vec2(1.0, TALL));
  float here = smoothstep(0.0, 0.4, level * 1.9 - r * 1.05);
  // Cyan light becomes molten gold, blue shadows dark red.
  float cold = max(color.g, color.b);
  vec3 red = vec3(mix(color.r, cold, 0.85), 0.42 * color.g * color.g + 0.06 * color.r, 0.12 * color.b + 0.05 * color.r);
  float sky = 1.0 - smoothstep(0.02, 0.1, depth);
  float disc = (1.0 - smoothstep(0.066, 0.076, r)) * sky;
  red = mix(red, color * vec3(0.95, 0.2, 0.1), disc);
  color = mix(color, red, here);
  return color + vec3(0.9, 0.1, 0.03) * (0.5 * exp(-max(r - 0.07, 0.0) * 15.0) * (1.0 - disc) + 0.1 * exp(-r * 3.0)) * sky * level;
}

// ---- Clock (uClock) ----
// Hour marks and hands on the blank face in uClockArea, painted on the surface itself (they move
// with it). `d` = the point on the face, its rim at length 1.
float clockHand(vec2 d, float turns, float len, float width) {
  vec2 q = rotate(d, turns * 6.28318); // the hand points up
  float w = width * (1.0 - 0.55 * clamp(q.y / len, 0.0, 1.0)); // tapers
  return (1.0 - smoothstep(w - 0.012, w + 0.012, abs(q.x))) * smoothstep(-0.17, -0.15, q.y) * (1.0 - smoothstep(len - 0.02, len, q.y));
}
vec3 clockFace(vec3 color, vec2 uv) {
  vec2 d = (uv - uClockArea.xy) / max(uClockArea.zw, 0.001);
  float r = length(d);
  if (r > 1.0) return color;
  // Marks: 12, longer and wider at 12, 3, 6 and 9.
  float s = fract(atan(d.x, d.y) / 6.28318 + 1.0) * 12.0;
  float hour = mod(floor(s + 0.5), 12.0);
  float main3 = 1.0 - step(0.5, mod(hour, 3.0));
  float side = abs(s - floor(s + 0.5)) / 12.0 * 6.28318 * r;
  float mark = (1.0 - smoothstep(0.0, 0.012, side - mix(0.014, 0.028, main3)))
             * smoothstep(0.0, 0.02, r - mix(0.78, 0.7, main3)) * (1.0 - smoothstep(0.88, 0.9, r));
  float ring = smoothstep(0.93, 0.945, r) * (1.0 - smoothstep(0.96, 0.975, r));
  float ink = max(max(mark, ring), max(clockHand(d, uClockHands.x, 0.5, 0.05), clockHand(d, uClockHands.y, 0.76, 0.036)));
  ink = max(ink, 1.0 - smoothstep(0.06, 0.075, r));
  color = mix(color, vec3(0.13, 0.08, 0.05), ink * uClock * 0.92);
  return mix(color, vec3(0.62, 0.12, 0.08), clockHand(d, uClockHands.z - (uTime - snowTime) / 60.0, 0.8, 0.014) * uClock);
}

// ---- Time stands still (uTimeStop) ----
const float STOP_TAP = 3.0; // seconds after a tap
// Holding (size above this when it ends) or just a tap.
const float STOP_HELD = 0.9;
// Sets the snow's clock. uTouch.w runs on after the finger lifts, so uTime - uTouch.w stays the moment it came
// down: the snow waits there, and catches up in a rush.
void stopTime() {
  float still = smoothstep(0.0, 1.0, uTouch.z);
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    if (b.w > 0.0 && b.w < STOP_HELD && b.z >= 0.0) still = max(still, 1.0 - smoothstep(STOP_TAP, STOP_TAP + 0.6, b.z));
  }
  still *= step(0.001, uTimeStop);
  snowTime = uTime - uTouch.w * still;
  snowStill = still;
  float moving = 4.0 * still * (1.0 - still);
  snowSmear = mix(0.16, 0.0, still) + 2.5 * moving * step(0.5, uTouch.w);
}
// The bell as time goes on: a wave of light from the clock at uClockArea.
vec3 bellWave(vec3 color, vec2 uv) {
  vec2 d = (uv - uClockArea.xy) * vec2(1.0, TALL);
  float r = length(d);
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    if (b.w <= 0.0 || b.z < 0.0) continue;
    float t = b.w < STOP_HELD ? b.z - STOP_TAP : b.z;
    if (t <= 0.0 || t > 2.0) continue;
    float left = 1.0 - t / 2.0;
    float x = r - 0.75 * t;
    float x2 = r - 0.75 * (t - 0.35);
    float wave = exp(-x * x * 260.0) + 0.5 * exp(-x2 * x2 * 260.0) * step(0.35, t);
    color += (color * 1.1 + vec3(0.1, 0.075, 0.035)) * wave * left * left * uTimeStop;
    color += color * exp(-r * r * 30.0) * exp(-t * 3.0) * 0.45 * uTimeStop;
  }
  return color;
}

// ---- Sky lanterns, the heart of stars, the village lights (uSkyLanterns, uStarHeart, uVillageLights) ----
const float HEART_FULL = 1.85; // a burst this big was held until the heart was whole

bool nearTree(vec2 p) {
  return uVillageLights > 0.0 && length((p - uTreeAt) * vec2(1.0, TALL)) < 0.1;
}

// One paper lantern. d = from its middle, in texture widths, y up; size = its width; px = a pixel's width.
// Returns its colour, times how much it covers in .a; the glow around it adds light only.
vec4 paperLantern(vec2 d, float size, float seed, float px, float level) {
  vec2 l = d / size;
  if (abs(l.x) > 2.4 || abs(l.y) > 2.4) return vec4(0.0);
  float flame = 0.88 + 0.12 * sin(uTime * (5.0 + 3.0 * hash(vec2(seed, 1.0))) + seed * 9.0) * sin(uTime * 3.1 + seed * 5.0);
  float y = (l.y + 0.65) / 1.3; // 0 = the open bottom, 1 = the top
  float top = max(y - 0.7, 0.0) / 0.3;
  float wide = mix(0.33, 0.5, smoothstep(0.0, 0.7, y)) * sqrt(max(1.0 - top * top, 0.0));
  float aa = 0.8 * px / size;
  float body = smoothstep(wide + aa, wide - aa, abs(l.x)) * smoothstep(-aa, aa, y) * step(y, 1.0);
  vec3 paper = mix(vec3(1.0, 0.7, 0.27), vec3(0.8, 0.24, 0.06), smoothstep(0.05, 1.0, y));
  float across = abs(l.x) / max(wide, 0.01);
  paper *= (1.0 - 0.35 * across * across) * (0.93 + 0.07 * cos(l.x / max(wide, 0.01) * 10.0)); // round, with seams
  paper += vec3(0.8, 0.6, 0.3) * exp(-(l.x * l.x * 16.0 + (y - 0.12) * (y - 0.12) * 14.0));   // the flame behind it
  paper *= mix(0.4, 1.0, smoothstep(0.035, 0.05 + aa, y));                                      // the ring it hangs on
  float r2 = dot(l, l);
  vec3 glow = vec3(1.0, 0.45, 0.13) * 0.26 * exp(-r2 * 1.9) * (1.0 - smoothstep(1.6, 2.4, sqrt(r2)));
  return vec4((paper * body + glow * (1.0 - body)) * flame, body) * level;
}

// `over` drawn on top of `under` (both as paperLantern returns them).
vec4 lanternOver(vec4 under, vec4 over) {
  return vec4(under.rgb * (1.0 - over.a) + over.rgb, under.a + over.a - under.a * over.a);
}

// All lanterns over one point: a few that always drift, one per tap, and a crowd after a long hold.
// They rise from the village (the lake's far shore) in three depths. `mirror` = seen in the lake.
vec4 skyLanterns(vec2 base, vec2 k, float depth, float px) {
  vec4 sum = vec4(0.0);
  float shore = uLakeArea.w + 0.02;
  for (int j = 0; j < 3; j++) {
    float f = float(j);
    float d = 0.1 + 0.09 * f;
    float seen = 1.0 - smoothstep(d + 0.04, d + 0.08, depth);
    if (seen <= 0.0) continue;
    vec2 p = base + k * (d - uFocusDepth);
    float cells = j == 0 ? 11.0 : (j == 1 ? 7.0 : 4.6);
    float size = j == 0 ? 0.017 : (j == 1 ? 0.027 : 0.043);
    float x = p.x * cells + 0.37 * f;
    float c = floor(x);
    float r = hash(vec2(c, 3.0 + f));
    float r2 = hash(vec2(c, 23.0 + f));
    float mid = 0.5 + 0.3 * (r2 - 0.5) + 0.09 * sin(uTime * (0.35 + 0.3 * r) + r * 40.0);
    float dx = (fract(x) - mid) / cells;
    vec4 one = vec4(0.0);
    // Always a few, small ones far away.
    if (j < 2 && r2 < 0.42) {
      float t = fract(uTime * 0.025 + r);
      float h = shore + t * 0.62;
      one = paperLantern(vec2(dx, (p.y - h) * TALL), size * (0.62 - 0.2 * t), r, px, smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.75, 1.0, t)) * 0.9);
    }
    for (int i = 0; i < 4; i++) {
      vec4 b = uBursts[i];
      if (b.w < HEART_FULL || b.z <= 0.0) continue;
      // Each column lets its own go, a little after its neighbours.
      float t = b.z - 0.5 - 2.6 * hash(vec2(c + float(i) * 7.0, 41.0 + f));
      if (t <= 0.0) continue;
      float h = shore + (0.055 * t + 0.0035 * t * t) * (0.75 + 0.5 * r);
      one = lanternOver(one, paperLantern(vec2(dx, (p.y - h) * TALL), size * (0.45 + 0.55 * smoothstep(0.0, 1.5, t)), r + float(i), px,
                                          smoothstep(0.0, 0.5, t) * (1.0 - smoothstep(uBurstLifeSec - 1.8, uBurstLifeSec - 0.1, b.z))));
    }
    sum = lanternOver(sum, one * seen);
  }
  // A tap's own lantern: up to the finger quickly, then on slowly.
  float open = 1.0 - smoothstep(0.34, 0.38, depth);
  if (open > 0.0) {
    vec2 p = base + k * (0.3 - uFocusDepth);
    for (int i = 0; i < 4; i++) {
      vec4 b = uBursts[i];
      if (b.w <= 0.0 || b.w >= HEART_FULL || b.z <= 0.0 || nearTree(b.xy)) continue;
      float h = shore + max(b.y - shore, 0.12) * (1.0 - exp(-b.z * 0.62)) + 0.012 * b.z;
      vec2 at = vec2(b.x + 0.016 * sin(b.z * 1.1) * smoothstep(0.0, 1.5, b.z), h);
      sum = lanternOver(sum, paperLantern((p - at) * vec2(1.0, TALL), 0.062 * (0.5 + 0.5 * smoothstep(0.0, 1.6, b.z)) * (1.0 - 0.035 * b.z), b.x, px,
                                          smoothstep(0.0, 0.25, b.z) * (1.0 - smoothstep(uBurstLifeSec - 1.8, uBurstLifeSec - 0.1, b.z)) * open));
    }
  }
  return sum;
}

// Right half of the heart, i = 0 (the dip) to 7 (the tip), a little uneven like a constellation. `side` = -1 or 1.
vec2 heartPoint(float i, float side) {
  float a = 3.14159 * (i / 7.0 + 0.09 * sin(6.28318 * i / 7.0)); // the points don't crowd at the dip and the tip
  float s = sin(a);
  vec2 q = vec2(s * s * s, (13.0 * cos(a) - 5.0 * cos(2.0 * a) - 2.0 * cos(3.0 * a) - cos(4.0 * a)) / 16.0);
  float inner = step(0.5, i) * step(i, 6.5);
  return q + 0.09 * inner * (vec2(hash(vec2(i, side + 5.0)), hash(vec2(i, side + 9.0))) - 0.5);
}

// Stars that join up into a heart while a finger is held down. Let go once it's whole: it beats twice, then the
// stars fall. Returns light.
vec3 starHeart(vec2 p, float px) {
  vec3 sum = vec3(0.0);
  for (int j = 0; j < 4; j++) {
    vec4 b = uBursts[j];
    if (b.w <= 0.0) continue;
    float drawn = clamp(((b.z < 0.0 ? -b.z : (b.w - 0.7) / 1.3) - 0.2) / 0.75, 0.0, 1.0);
    float whole = b.z < 0.0 ? smoothstep(0.98, 1.0, drawn) : step(HEART_FULL, b.w);
    float beat = 0.0;
    float drop = 0.0;
    if (b.z >= 0.0) {
      if (whole < 0.5) drawn *= 1.0 - smoothstep(0.0, 0.7, b.z); // not finished: it comes undone
      else {
        drawn = 1.0;
        beat = exp(-pow((b.z - 0.2) * 6.0, 2.0)) + exp(-pow((b.z - 0.95) * 6.0, 2.0));
        drop = max(b.z - 1.9, 0.0);
      }
    } else beat = 0.35 * whole;
    if (drawn <= 0.0 || drop > 3.0) continue;
    vec2 q = (p - uHeartAt) * vec2(1.0, TALL) / (0.2 * (1.0 + 0.05 * beat));
    if (abs(q.x) > 1.9 || q.y > 1.5 || q.y < -4.0) continue;
    float side = q.x < 0.0 ? -1.0 : 1.0;
    q.x = abs(q.x);
    float w = max(1.1 * px, 0.0011) / 0.2;
    float lines = 0.0;
    float stars = 0.0;
    vec2 last = heartPoint(0.0, side);
    for (int i = 0; i < 8; i++) {
      float n = float(i);
      vec2 at = heartPoint(n, side);
      if (i > 0 && drop < 0.5) {
        vec2 dir = (at - last) * clamp(drawn * 7.0 - n + 1.0, 0.0, 1.0);
        float len = dot(dir, dir);
        if (len > 0.0) {
          vec2 e = q - last - dir * clamp(dot(q - last, dir) / len, 0.0, 1.0);
          float r2 = dot(e, e);
          lines = max(lines, exp(-r2 / (w * w)) * 0.75 + (0.1 + 0.3 * beat) * exp(-r2 * 260.0));
        }
      }
      last = at;
      float on = smoothstep(n - 0.3, n + 0.1, drawn * 7.0);
      if (on <= 0.0) continue;
      float r = hash(vec2(n, side + 31.0));
      float t = max(drop - 0.8 * r, 0.0);
      vec2 fall = vec2(0.45, -1.0);
      vec2 e = q - at - fall * (0.5 * t + 1.1 * t * t);
      float size = (0.022 + 0.014 * r) * (1.0 + 0.5 * beat);
      float twinkle = 0.8 + 0.2 * sin(uTime * (3.0 + 4.0 * r) + r * 30.0);
      float star = exp(-dot(e, e) / (size * size))
                 + 0.55 * (exp(-abs(e.x) / (size * 2.6) - abs(e.y) / w * 1.3) + exp(-abs(e.y) / (size * 2.6) - abs(e.x) / w * 1.3));
      if (t > 0.0) {
        // Falling: a streak behind it.
        vec2 dir = normalize(fall);
        float behind = -dot(e, dir);
        float off = dot(e, vec2(dir.y, -dir.x));
        star += step(0.0, behind) * exp(-behind / (0.1 + 0.35 * t)) * exp(-off * off / (w * w * 1.5)) * 0.8;
      }
      stars = max(stars, star * twinkle * on * (1.0 - smoothstep(0.7, 1.5, t)));
    }
    sum += mix(vec3(0.6, 0.78, 1.0), vec3(1.0, 0.72, 0.62), whole) * lines * (1.0 - smoothstep(0.0, 0.5, drop)) + vec3(1.0, 0.95, 0.86) * stars * 1.3;
  }
  return sum * uStarHeart;
}

// A tap on the tree at uTreeAt: the village goes dark, then the light runs out from the tree, house by house, also in the lake.
vec3 villageLights(vec3 color, vec2 uv, float depth) {
  float warm = smoothstep(0.03, 0.2, color.r - color.b) * (1.0 - smoothstep(0.3, 0.36, depth)) * smoothstep(0.01, 0.03, depth);
  if (warm <= 0.0) return color;
  float dx = uv.x - uTreeAt.x;
  float tree = smoothstep(0.034, 0.024, abs(dx)) * step(-0.03, uv.y - uTreeAt.y);
  float house = floor(uv.x * 44.0);
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    if (b.w <= 0.0 || b.z <= 0.0 || !nearTree(b.xy)) continue;
    float t = b.z;
    float arrive = 0.75 + 3.2 * abs(dx) + 0.4 * hash(vec2(house, 5.0)) * (1.0 - tree);
    float lit = smoothstep(arrive, arrive + 0.12, t);
    float dark = smoothstep(0.0, 0.35, t) * (1.0 - lit) * warm * (1.0 - tree) * uVillageLights;
    color = mix(color, dot(color, vec3(0.299, 0.587, 0.114)) * vec3(0.24, 0.32, 0.55), dark * 0.92);
    float after = lit * (1.0 - smoothstep(uBurstLifeSec - 3.0, uBurstLifeSec, t));
    float more = lit * exp(-max(t - arrive, 0.0) * 2.0) * 1.1 + after * 0.3 + tree * exp(-pow((t - 0.6) * 3.0, 2.0)) * 0.5;
    color += color * warm * more * (1.0 - 0.6 * tree) * vec3(1.0, 0.68, 0.36) * uVillageLights;
  }
  return color;
}

vec3 villageNight(vec3 color, vec2 uv, vec2 base, vec2 k, float depth) {
  if (uVillageLights > 0.0) color = villageLights(color, uv, depth);
  float px = 0.0009 * uCover.x;
  float sky = 1.0 - smoothstep(0.02, 0.045, depth);
  float lake = smoothstep(uLakeArea.y, uLakeArea.y + 0.05, uv.y) * (1.0 - smoothstep(uLakeArea.w - 0.012, uLakeArea.w, uv.y))
             * (1.0 - smoothstep(0.35, 0.45, depth));
  // In the lake: upside down, squeezed, and broken up along the ice.
  vec2 seen = base;
  if (lake > 0.0) seen = vec2(base.x + 0.012 * (noise(vec2(uv.x * 26.0, uv.y * 330.0)) - 0.5), uLakeArea.w + (uLakeArea.w - uv.y) * 2.4);
  if (uStarHeart > 0.0) {
    if (sky > 0.0) color += starHeart(base - k * uFocusDepth, px) * sky;
    else if (lake > 0.0) color += starHeart(seen, 0.004) * lake * 0.25;
  }
  if (uSkyLanterns > 0.0) {
    if (lake > 0.0) color += skyLanterns(seen, vec2(0.0), 0.0, 0.006).rgb * lake * 0.42 * uSkyLanterns;
    else {
      vec4 l = skyLanterns(base, k, depth, px) * uSkyLanterns;
      color = color * (1.0 - l.a) + l.rgb;
    }
    // A crowd of them warms the snow and the coats.
    float crowd = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 b = uBursts[i];
      if (b.w >= HEART_FULL && b.z > 0.0) crowd = max(crowd, smoothstep(0.8, 3.5, b.z) * (1.0 - smoothstep(uBurstLifeSec - 3.0, uBurstLifeSec, b.z)));
    }
    color += color * vec3(0.5, 0.2, 0.02) * crowd * (1.0 - sky) * 0.6 * uSkyLanterns;
  }
  return color;
}

// ---- Countdown (uCountdown) ----
// Held: the city goes dim, then its lights come back floor by floor from the bottom of uPowerArea to the top.
// Let go: they flare, and so does what's bright close by (glasses, a lantern).
vec3 countdownLights(vec3 color, vec2 uv, float depth, float luma) {
  float charge = 0.0;
  float flare = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    if (b.w <= 0.0) continue;
    if (b.z < 0.0) charge = max(charge, -b.z);
    else flare = max(flare, smoothstep(0.8, 1.9, b.w) * exp(-max(b.z - FW_RISE, 0.0) * 2.2));
  }
  charge = max(charge - 0.05, 0.0) / 0.95;
  float city = (1.0 - smoothstep(0.3, 0.42, depth)) * uCountdown;
  float h = (uv.y - uPowerArea.y) / max(uPowerArea.w - uPowerArea.y, 0.001);
  float on = smoothstep(0.03, 0.18, charge);
  float built = smoothstep(0.015, 0.05, depth); // the open sky only goes a little darker
  float level = charge * 1.12 - 0.04;
  float filled = 1.0 - smoothstep(level - 0.02, level + 0.02, h + 0.05 * (hash(vec2(floor(uv.x * 34.0), 2.0)) - 0.5));
  float lamps = smoothstep(0.16, 0.5, luma);
  vec3 held = color * mix(0.3, 1.0 + 1.1 * lamps, filled);
  held = mix(color * 0.72, held, built);
  held += vec3(1.0, 0.72, 0.35) * built * exp(-pow((h - level) * 16.0, 2.0)) * (0.06 + 0.7 * lamps) * step(h, 1.15);
  color = mix(color, held, on * city);
  color += color * lamps * flare * city * 1.3;
  return color + color * smoothstep(0.5, 0.85, luma) * flare * (1.0 - city) * 0.8;
}

// ---- Smoke (uSmoke) ----
// Thin smoke curling up from uSmokeAt, thicker for a while after a tap near it.
vec3 chimneySmoke(vec3 color, vec2 base, vec2 k) {
  float d = texture2D(uDepth, uSmokeAt - vec2(0.0, 0.015)).r; // the chimney's own depth
  vec2 p = (base + k * (d - uFocusDepth) - uSmokeAt) * vec2(1.0, TALL);
  if (p.y < -0.01 || p.y > 0.75) return color;
  float puff = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    if (b.w <= 0.0 || b.z < 0.0 || length((b.xy - uSmokeAt) * vec2(1.0, TALL)) > 0.24) continue;
    float front = b.z * 0.24; // how high the puff has risen
    puff = max(puff, smoothstep(front + 0.03, front - 0.05, p.y) * smoothstep(front - 0.55, front - 0.1, p.y) * (1.0 - smoothstep(0.6, 1.0, burstTime(b))));
  }
  float up = p.y;
  float t = uTime;
  float bend = up * (0.22 + 0.12 * sin(t * 0.23)) + 0.07 * up * sin(up * 11.0 - t * 1.1) + 0.05 * (noise(vec2(up * 7.0 - t * 0.55, 3.0)) - 0.5) * smoothstep(0.0, 0.2, up);
  float width = 0.018 + 0.15 * up + 0.03 * puff;
  float x = (p.x + bend) / width;
  vec2 q = vec2((p.x + bend) * 13.0, up * 11.0 - t * 1.3);
  float n = 0.6 * noise(q + 0.8 * noise(q * 1.7 + 5.0)) + 0.4 * noise(q * 2.6 + 11.0);
  float body = exp(-x * x * 1.6) * smoothstep(0.18, 0.75, n) * smoothstep(-0.005, 0.03, up);
  float a = body * (0.42 * exp(-up * 4.0) + 0.62 * puff * exp(-up * 1.6)) * uSmoke;
  // Paler against a bright sky, or it wouldn't show there.
  float bright = smoothstep(0.2, 0.5, dot(color, vec3(0.3, 0.59, 0.11)));
  return mix(color, mix(vec3(0.5, 0.56, 0.7), vec3(0.82, 0.83, 0.9), bright) + 0.25 * n, min(a * (1.0 + 0.5 * bright), 0.85));
}

// ---- Sleigh (uSleigh) ----
float limb(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
}
// A galloping reindeer, facing right, about 0.35 long. Returns the distance to it.
float reindeer(vec2 p, float gait) {
  float c = cos(gait);
  float s = sin(gait);
  float d = limb(p, vec2(-0.09, 0.0), vec2(0.065, 0.012)) - 0.05;
  d = min(d, limb(p, vec2(0.075, 0.02), vec2(0.13, 0.11)) - 0.03);
  d = min(d, limb(p, vec2(0.135, 0.118), vec2(0.185, 0.1)) - 0.021);
  d = min(d, limb(p, vec2(0.125, 0.13), vec2(0.09, 0.215)) - 0.006);
  d = min(d, limb(p, vec2(0.108, 0.172), vec2(0.145, 0.215)) - 0.005);
  d = min(d, limb(p, vec2(0.07, -0.01), vec2(0.115 + 0.055 * c, -0.115 + 0.03 * s)) - 0.01);
  d = min(d, limb(p, vec2(0.05, -0.01), vec2(0.085 - 0.055 * s, -0.115 + 0.03 * c)) - 0.01);
  d = min(d, limb(p, vec2(-0.09, -0.01), vec2(-0.135 - 0.055 * c, -0.115 - 0.03 * s)) - 0.011);
  return min(d, limb(p, vec2(-0.075, -0.01), vec2(-0.1 + 0.055 * s, -0.12 + 0.025 * c)) - 0.011);
}
float santaSleigh(vec2 p) {
  float d = limb(p, vec2(-0.96, 0.005), vec2(-0.58, -0.01)) - 0.07;
  d = min(d, limb(p, vec2(-0.57, -0.02), vec2(-0.48, 0.085)) - 0.033);
  d = min(d, limb(p, vec2(-0.98, 0.0), vec2(-1.03, 0.14)) - 0.035);
  d = min(d, limb(p, vec2(-1.04, -0.125), vec2(-0.52, -0.125)) - 0.009);
  d = min(d, limb(p, vec2(-0.52, -0.125), vec2(-0.44, -0.06)) - 0.009);
  d = min(d, limb(p, vec2(-0.86, -0.12), vec2(-0.84, -0.05)) - 0.008);
  d = min(d, limb(p, vec2(-0.64, -0.12), vec2(-0.66, -0.05)) - 0.008);
  d = min(d, limb(p, vec2(-0.7, 0.05), vec2(-0.685, 0.13)) - 0.066);
  d = min(d, length(p - vec2(-0.67, 0.222)) - 0.042);
  d = min(d, limb(p, vec2(-0.68, 0.25), vec2(-0.75, 0.27)) - 0.02);
  d = min(d, limb(p, vec2(-0.67, 0.14), vec2(-0.58, 0.11)) - 0.022);
  d = min(d, length((p - vec2(-0.875, 0.12)) * vec2(1.0, 0.9)) - 0.105);
  return min(d, limb(p, vec2(-0.59, 0.1), vec2(0.8, 0.035)) - 0.0028); // the reins
}
const float SLEIGH_SIZE = 0.115; // half its length, in UV across the image
// Where the path runs at x, from the moon's centre: over its middle, a little lower at both ends.
float sleighPath(float x, float seed) {
  return 0.012 - 0.32 * x * x + 0.05 * x + 0.02 * (seed - 0.5);
}
vec3 sleighRide(vec3 color, vec2 p, float depth) {
  vec4 ride = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    if (b.w > 0.0 && b.z >= 0.0 && length((b.xy - uFlareAt) * vec2(1.0, TALL)) < 0.19 && (ride.w <= 0.0 || b.z < ride.z)) ride = b;
  }
  float t = burstTime(ride);
  if (ride.w <= 0.0 || t >= 1.0) return color;
  float open = (1.0 - smoothstep(0.12, 0.2, depth)) * uSleigh; // in front of the moon, behind the roof
  float seed = fract(ride.x * 7.7 + ride.y * 3.1);
  vec2 d = (p - uFlareAt) * vec2(1.0, TALL);
  // Slows down a little in front of the moon.
  float u = min(t / 0.86, 1.0) * 2.0 - 1.0;
  float x = 0.75 * (0.62 * u + 0.38 * u * u * u);
  float bob = 0.004 * sin(uTime * 3.1);

  // Gold dust along the path behind it, sinking and going out.
  float behind = x - SLEIGH_SIZE * 0.8 - d.x;
  if (behind > 0.0) {
    float path = sleighPath(d.x, seed) - 0.09 * behind * behind;
    float spread = 0.012 + 0.07 * behind;
    float dy = (d.y - path) / spread;
    vec2 q = vec2(d.x * 95.0, d.y * 95.0 + uTime * 0.5);
    vec2 cell = floor(q);
    float h = hash(cell + 3.0);
    vec2 f = fract(q) - 0.5 - 0.5 * (vec2(hash(cell + 7.0), hash(cell + 13.0)) - 0.5);
    float speck = exp(-dot(f, f) * 42.0) * step(h, 0.55) * pow(0.5 + 0.5 * sin(uTime * (4.0 + 6.0 * h) + h * 70.0), 2.0);
    float fade = exp(-behind * 3.6) * (1.0 - smoothstep(0.86, 1.0, t));
    color += (vec3(1.0, 0.72, 0.3) * speck * 2.6 + vec3(1.0, 0.6, 0.22) * 0.24) * exp(-dy * dy) * fade * open;
  }

  vec2 at = vec2(x, sleighPath(x, seed) + bob);
  vec2 q = rotate(d - at, -atan(0.05 - 0.64 * x)) / SLEIGH_SIZE;
  if (max(abs(q.x) - 1.15, abs(q.y) - 0.4) < 0.0) {
    float shape = santaSleigh(q);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      shape = min(shape, reindeer(q - vec2(-0.12 + 0.37 * fi, 0.02 + 0.012 * sin(uTime * 9.0 + fi * 2.0)), uTime * 11.0 + fi * 1.7));
    }
    // A silhouette, with the moon's light on its edge.
    float body = 1.0 - smoothstep(-0.006, 0.007, shape);
    float edge = smoothstep(-0.022, 0.0, shape) * body;
    color = mix(color, vec3(0.02, 0.025, 0.06) + vec3(0.42, 0.5, 0.7) * edge * smoothstep(0.1, 0.3, abs(x)), body * open);
    vec2 nose = q - vec2(0.825, 0.125);
    color += vec3(1.0, 0.18, 0.1) * (exp(-dot(nose, nose) * 2500.0) + 0.4 * exp(-dot(nose, nose) * 160.0)) * open;
  }
  return color;
}

// ---- Time of day (uDayNight) ----
// A swipe turns the sunset in the picture into day (uTimeOfDay -1) or night (1). The sky above uHorizon
// is repainted in the new light, keeping the picture's clouds; everything else is regraded.
// What's sky is told by the picture, not by the depth map, whose edges run a few px outside a figure
// (skyMatte). So no orange rim stays around hair.
const float SUN_RADIUS = 0.036;
float lum(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

// How much of the pixel read at `at` is sky (0..1): there bg.webp, which has only sky, is the same as the image.
// Not where bg.webp is dark: that's a trunk or a hill it still has.
// Something darker than the sky (hair) is let through more gradually: its soft edge is half sky.
float skyMatte(vec3 color, vec3 back) {
  float full = lum(color) < lum(back) ? 0.38 : 0.2;
  return (1.0 - smoothstep(0.07, full, distance(color, back))) * smoothstep(0.3, 0.42, lum(back));
}

// Stars on the farthest layer: at most one per cell, twinkling.
float nightStars(vec2 p, float cells, float density, float seed) {
  vec2 q = vec2(p.x, p.y * TALL) * cells;
  vec2 cell = floor(q);
  float r = hash(cell + seed);
  if (r > density) return 0.0;
  float r2 = hash(cell + seed + 7.0);
  vec2 d = fract(q) - 0.25 - 0.5 * vec2(r2, hash(cell + seed + 13.0));
  float size = mix(0.05, 0.1, r2 * r2) * cells / 40.0;
  return exp(-dot(d, d) / (size * size)) * (0.35 + 0.65 * r2) * (0.75 + 0.25 * sin(uTime * (1.0 + 2.5 * r2) + r2 * 50.0));
}

// ---- Blizzard (uBlizzard) ----
// How much of the picture a finger has lately drawn over is how hard it storms: it dies down as the mask fades.
float stormLevel() {
  float sum = 0.0;
  for (int i = 0; i < 4; i++)
    for (int j = 0; j < 4; j++) sum += texture2D(uWipe, vec2(0.14 + 0.24 * float(i), 0.17 + 0.2 * float(j))).r;
  return sum / 16.0;
}
// Driven snow: streaks along the wind, never at rest.
float drivenSnow(vec2 p, float cells, float speed, float seed) {
  vec2 s = rotate(vec2(p.x, p.y * TALL), -0.42 - 0.1 * noise(p * 2.0 + vec2(uTime * 0.7, seed)));
  s.y += 0.04 * noise(vec2(s.x * 3.0 + uTime * 1.6, seed));
  vec2 q = s * vec2(cells * 0.36, cells);
  float row = floor(q.y);
  q.x += uTime * speed * cells * 0.36 * (0.75 + 0.5 * hash(vec2(row, seed))) + hash(vec2(row, seed + 3.0)) * 31.0;
  vec2 cell = floor(q);
  float r = hash(cell + seed);
  if (r > 0.42) return 0.0;
  vec2 f = fract(q) - 0.5;
  f.y -= (hash(cell + seed + 9.0) - 0.5) * 0.6;
  return (1.0 - smoothstep(0.02, 0.17, abs(f.y))) * (1.0 - smoothstep(0.1, 0.45, abs(f.x))) * (0.4 + 1.4 * r);
}
vec3 blizzard(vec3 color, vec2 uv, vec2 base, vec2 k, float depth) {
  float level = stormLevel();
  if (level <= 0.0) return color;
  float storm = smoothstep(0.05, 0.27, level) * uBlizzard;
  // As it clears: stars, more than there were.
  vec2 far = base - k * uFocusDepth;
  float clearing = smoothstep(0.0, 0.05, level) * (1.0 - smoothstep(0.07, 0.17, level)) * uBlizzard;
  float sky = smoothstep(1.0 - uHorizon, 1.0 - uHorizon + 0.12, uv.y) * (1.0 - smoothstep(0.02, 0.05, depth));
  if (clearing > 0.0) {
    color *= mix(1.0, 0.72, clearing * sky);
    color += vec3(0.85, 0.92, 1.0) * (nightStars(far, 34.0, 0.35, 3.0) + 0.7 * nightStars(far, 60.0, 0.35, 19.0)) * clearing * sky;
  }
  // Whiteout: thicker the farther away, in banks that race past. Lit windows still show, blurred.
  vec2 q = vec2(uv.x, uv.y * TALL);
  float bank = 0.6 * noise(q * vec2(2.2, 4.0) + vec2(uTime * 1.5, -uTime * 0.35)) + 0.4 * noise(q * vec2(5.0, 11.0) + vec2(uTime * 2.7, -uTime * 0.6));
  vec3 around = texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb;
  float lamp = smoothstep(0.2, 0.5, color.r - color.b) * smoothstep(0.5, 0.8, color.r) * smoothstep(0.02, 0.06, depth);
  vec3 white = vec3(0.5, 0.58, 0.72) * (0.8 + 0.35 * bank) + vec3(0.9, 0.5, 0.2) * smoothstep(0.02, 0.3, around.r - around.b) * smoothstep(0.02, 0.06, depth) * 0.3;
  float thick = mix(0.97, 0.3, smoothstep(0.0, 0.7, depth)) * (0.72 + 0.5 * bank);
  color = mix(color, white, clamp(thick * (1.0 - 0.6 * lamp), 0.0, 0.96) * storm);
  float flakes = max(drivenSnow(base + k * (0.2 - uFocusDepth), 60.0, 0.9, 3.0) * 0.6,
                 max(drivenSnow(base + k * (0.55 - uFocusDepth), 32.0, 1.4, 5.0) * 0.8, drivenSnow(base + k * (1.0 - uFocusDepth), 13.0, 2.2, 7.0) * 0.6));
  return mix(color, vec3(0.9, 0.94, 1.0), min(flakes, 1.0) * storm);
}

// The moon: a disc with soft grey seas, and its glow. Returns vec4(colour, coverage); the glow is in `glow`.
vec4 nightMoon(vec2 p, vec2 at, out float glow) {
  vec2 d = (p - at) * vec2(1.0, TALL) / 0.05;
  float r = length(d);
  glow = exp(-r * 0.75) * 0.5;
  float seas = smoothstep(0.35, 0.75, noise(d * 1.7 + 4.0) * 0.65 + noise(d * 4.5 + 9.0) * 0.35);
  return vec4(vec3(1.0, 0.97, 0.88) * (1.0 - 0.28 * seas) * (1.0 - 0.12 * r * r), 1.0 - smoothstep(0.94, 1.0, r));
}

// `sunset` = the finished pixel at time 0, which it sets off from. `color` = the same without the sky that
// shows through at soft edges: only for the land and the figure, it's near black where there was just sky.
// `ground` = where the picture was read. `far` = the point on the farthest layer, `at` = the same with the
// clouds' own movement: the sky is read there, which has no jumps at the figure's edges (they'd show as
// streaks). `open` = how much of this pixel is sky, or land behind the figure. Needs the background layer.
vec3 timeOfDay(vec3 sunset, vec3 color, vec2 ground, vec2 at, vec2 far, float open) {
  at = mirrorUv(at);
  float t = uTimeOfDay * uDayNight;
  float start = smoothstep(0.0, 0.06, abs(t)); // nothing jumps as it sets off
  float night = smoothstep(0.12, 0.85, t);
  float dusk = smoothstep(0.0, 0.45, t);
  float day = smoothstep(0.08, 0.8, -t);
  float horizon = 1.0 - uHorizon;

  // The sky alone, and softened (a small mip level of the background layer).
  vec3 back = texture2D(uBg, at).rgb;
  vec3 soft = texture2D(uBg, at, 5.0).rgb;
  float sky = open * smoothstep(-0.006, 0.01, at.y - horizon);

  // ---- Sky ----
  // The picture's own sun goes: the sky on both sides of it closes over.
  vec2 fromSun = (at - uFlareAt) * vec2(1.0, TALL);
  float sunSpot = 1.0 - smoothstep(SUN_RADIUS * 1.15, SUN_RADIUS * 2.2, length(fromSun));
  float side = clamp(fromSun.x / 0.2 + 0.5, 0.0, 1.0);
  vec3 closed = mix(texture2D(uBg, mirrorUv(at - vec2(0.09, 0.0))).rgb, texture2D(uBg, mirrorUv(at + vec2(0.09, 0.0))).rgb, side);
  back = mix(back, closed, sunSpot * start);

  float h = clamp((at.y - horizon) / max(1.0 - horizon, 0.01), 0.0, 1.0);
  float detail = clamp(lum(back) - lum(soft), -0.12, 0.12) * mix(1.0, smoothstep(0.05, 0.16, length(fromSun)), start);
  float cloud = clamp(0.5 + detail * 4.0, 0.0, 1.0);

  vec3 evening = back * mix(vec3(1.0), vec3(0.72, 0.5, 0.72), dusk);
  vec3 dark = mix(vec3(0.13, 0.15, 0.33), vec3(0.018, 0.035, 0.12), sqrt(h))
            + vec3(0.2, 0.1, 0.11) * exp(-h * 9.0) + detail * vec3(0.32, 0.38, 0.65);
  float moonGlow;
  vec4 moon = nightMoon(far, vec2(min(uFlareAt.x, 0.7), horizon - 0.05 + 0.22 * smoothstep(0.35, 1.0, t)), moonGlow);
  float stars = nightStars(far, 34.0, 0.3, 3.0) + nightStars(far, 60.0, 0.3, 19.0) * 0.7;
  dark += vec3(0.85, 0.92, 1.0) * stars * smoothstep(0.03, 0.3, h) * smoothstep(0.45, 1.0, night) * (1.0 - 0.5 * cloud);
  dark += vec3(0.4, 0.5, 0.75) * moonGlow * night;
  dark = mix(dark, moon.rgb, moon.a * night);

  vec3 noon = mix(vec3(0.7, 0.86, 0.95), vec3(0.2, 0.5, 0.88), pow(h, 0.6));
  noon = mix(noon, vec3(0.97, 0.98, 1.0), smoothstep(0.5, 1.0, cloud) * 0.75);

  vec3 air = mix(mix(evening, dark, night), noon, day);

  // The sun itself: sinks behind the horizon towards night, climbs and whitens towards day.
  vec2 sunAt = uFlareAt + vec2(0.0, t > 0.0 ? -0.2 * t : -0.75 * t);
  float r = length((far - sunAt) * vec2(1.0, TALL)) / SUN_RADIUS;
  vec3 sunColor = mix(vec3(1.0, 0.86, 0.36), vec3(1.0, 0.99, 0.92), day);
  air += sunColor * exp(-r * 0.8) * 0.35 * start * (1.0 - night);
  air = mix(air, sunColor, (1.0 - smoothstep(0.92, 1.0, r)) * start * (1.0 - night));

  // ---- Land and figure ----
  float l = lum(color);
  vec3 land = color * mix(vec3(1.0), vec3(0.72, 0.6, 0.76), dusk);
  vec3 moonlit = mix(color, vec3(l), 0.4) * vec3(0.26, 0.35, 0.62);
  land = mix(land, moonlit, night);
  land = mix(land, min(color * vec3(0.94, 1.1, 1.36) + 0.02, 1.0), day);
  float below = horizon - ground.y;
  // The evening sun on the edges of the hair goes.
  land = mix(land, vec3(lum(land)), 0.55 * day * (1.0 - smoothstep(0.3, 0.55, l)) * step(below, 0.0));
  // The far hills take the colour of the air in front of them.
  float hills = open * exp(-max(below, 0.0) * 28.0);
  land = mix(land, l * vec3(0.92, 1.12, 1.28), hills * day * 0.9);

  // City lights come on in the band below the horizon.
  float city = open * smoothstep(0.012, 0.022, below) * (1.0 - smoothstep(0.03, 0.085, below));
  vec2 q = vec2(ground.x, ground.y * TALL) * vec2(130.0, 210.0);
  q.x += hash(vec2(floor(q.y), 3.0)); // no columns
  vec2 cell = floor(q);
  float seed = hash(cell + 41.0);
  vec2 f = fract(q) - 0.3 - 0.4 * vec2(hash(cell + 11.0), hash(cell + 23.0));
  float on = step(seed, 0.42) * smoothstep(seed * 2.0, seed * 2.0 + 0.1, dusk * 0.5 + night * 0.5); // one after another
  float lamp = exp(-dot(f, f) * 22.0) * on * (0.3 + 0.7 * hash(cell + 31.0)) * (0.85 + 0.15 * sin(uTime * (1.0 + 2.0 * seed) + seed * 90.0));
  vec3 lampColor = mix(vec3(1.0, 0.62, 0.25), vec3(1.0, 0.9, 0.7), hash(cell + 5.0));
  land += (lampColor * lamp * 0.9 + vec3(0.2, 0.1, 0.05) * night) * city;

  return mix(sunset, mix(land, air, sky), start);
}

// ---- Space (uAccretion, uInfall, uJets, uCockpit, uWarp, uCityLights) ----
// Only the general inputs: uBursts, and uWipe to tell a drag from a tap or a hold.

// What the bursts add up to, worked out once: how far a hold is charged (0..1), seconds since the last one was
// let go, and how strong that one was (0 = none).
vec3 surge = vec3(0.0, 99.0, 0.0);
float spaceTap[4];     // 1 = this burst is a tap
float diskHeat = 0.0;  // the disk flaring up as it swallows something
float clearGlass = 0.0; // how far the steam on the window gives way

// A drag ends in a burst too. It was one if the stroke through a circle around it was drawn while that finger
// was down. (Needs a wipeRadius of 0.065 or more, or the stroke can pass between the points.)
const float HOLD_SECONDS = 1.5; // burstChargeMs
bool dragged(vec4 b) {
  float fresh = 0.0;
  for (int i = 0; i < 12; i++) {
    float turn = float(i) * 0.5236;
    fresh = max(fresh, texture2D(uWipe, b.xy + 0.14 * vec2(cos(turn), sin(turn) / TALL)).r);
  }
  if (fresh <= 0.0) return false;
  float since = max(b.z - uBurstRiseSec, 0.0);
  float held = HOLD_SECONDS * clamp(b.z < 0.0 ? (-b.z - 0.05) / 0.95 : (b.w - 0.7) / 1.3, 0.0, 1.0);
  float age = (1.0 - fresh) * uWipeRefreezeSec;
  return age < since + held + 0.12 && age > since - 0.15;
}

void sortSpace() {
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    spaceTap[i] = 0.0;
    if (b.w <= 0.0) continue;
    if (dragged(b)) continue;
    float power = surgePower(b);
    float gone = b.z < 0.0 ? 0.0 : 1.0;
    if (uWarp + uCityLights > 0.0) {
      // The console starts the engines, a tap too. Anywhere else is the view outside.
      if (b.y > uPowerArea.w) {
        spaceTap[i] = gone;
        continue;
      }
      power = max(power, 0.5 * gone);
    } else {
      spaceTap[i] = gone * step(power, 0.0);
    }
    if (gone < 0.5) {
      surge.x = max(surge.x, power);
    } else if (power > 0.0 && b.z - uBurstRiseSec < surge.y) {
      surge.y = b.z - uBurstRiseSec;
      surge.z = power;
    }
  }
}
// The charge, dying away quickly once let go.
float surgeHold() {
  return max(surge.x, surge.z * exp(-7.0 * surge.y));
}

// The hole pulls the sky in while it charges; let go, a wave of bent space runs outwards. `p` = the point on the
// hole's layer. Returns the shift in UV.
const float HOLE_DEPTH = 0.08;
vec2 holeShift(vec2 p) {
  vec2 d = (p - uHoleArea.xy) * vec2(1.0, TALL);
  float r = length(d);
  float R = uHoleArea.z;
  vec2 n = d / max(r, 0.001);
  float pull = 0.05 * surgeHold() * smoothstep(0.9 * R, 1.6 * R, r) * exp(-1.5 * max(r - R, 0.0));
  float x = r - R - 1.1 * surge.y;
  float wave = 0.04 * surge.z * exp(-120.0 * x * x - 1.6 * surge.y) * smoothstep(0.0, 0.1, surge.y);
  return (n * (pull - wave) + vec2(n.y, -n.x) * pull) * vec2(1.0, 1.0 / TALL) * uJets;
}

// Where something falling in is, from the hole's middle: round and round with the disk, ever faster and flatter.
// `from` = where it started, u = 0..1 on its way.
vec2 fallPath(vec2 from, float u) {
  vec2 q = rotate(from, -uSpinAngle);
  float R = uHoleArea.z;
  float r = mix(max(length(q), 1.15 * R), 0.7 * R, u * u);
  float a = atan(q.y, q.x + 0.0001) + 1.2 * u + 6.5 * u * u * u;
  return rotate(vec2(cos(a), sin(a) * mix(1.0, 0.4, smoothstep(0.0, 0.8, u))) * r, uSpinAngle);
}
// Asteroids from taps: each spirals in, glowing hotter, is drawn out long, and flares up the disk.
const float INFALL_SECONDS = 2.4;
vec3 infall(vec3 color, vec2 d, float open) {
  float R = uHoleArea.z;
  float r = length(d);
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    float t = b.z - uBurstRiseSec;
    if (spaceTap[i] < 0.5 || t <= 0.0) continue;
    float seed = fract(b.x * 7.3 + b.y * 3.7);
    vec2 from = (b.xy - uHoleArea.xy) * vec2(1.0, TALL);
    float u = t / INFALL_SECONDS;
    if (u < 1.0) {
      vec2 at = fallPath(from, u);
      vec2 next = fallPath(from, u + 0.01) - at;
      vec2 way = next / max(length(next), 0.00001);
      // The far side of its way round is behind the hole.
      float seen = 1.0 - step(0.0, rotate(d, -uSpinAngle).y) * (1.0 - smoothstep(0.95 * R, R, r)) * smoothstep(0.3, 0.5, u);
      seen *= open * smoothstep(0.0, 0.05, t);
      // Its tail: where it just was.
      float tail = 0.0;
      vec2 last = at;
      for (int j = 1; j <= 9; j++) {
        float back = float(j) / 9.0;
        vec2 was = fallPath(from, max(u - 0.17 * back, 0.0)) + vec2(0.00001 * float(j), 0.0); // (never the same point twice)
        float far = limb(d, last, was);
        tail = max(tail, (exp(-far * far * 26000.0) + 0.35 * exp(-far * far * 2600.0)) * (1.0 - back));
        last = was;
      }
      color += mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.8, 0.5), u) * tail * (0.12 + 1.1 * u) * seen;
      // The rock.
      float stretch = 1.0 + 3.0 * u * u * u;
      vec2 q = d - at;
      q = vec2(dot(q, way), dot(q, vec2(-way.y, way.x))) / (0.024 * (1.0 - 0.5 * u) * vec2(stretch, 1.0 / sqrt(stretch)));
      float edge = length(q) + (noise(q * 1.7 + seed * 40.0) - 0.5) * 0.6;
      float lit = clamp(dot(d - at, -at) / (0.024 * max(length(at), 0.001)), 0.0, 1.0); // the side facing the disk
      vec3 rock = vec3(0.2, 0.16, 0.14) * (0.4 + noise(q * 3.0 + seed * 20.0)) + vec3(1.0, 0.5, 0.16) * lit * 0.8;
      color = mix(color, mix(rock, vec3(1.25, 0.9, 0.5), u * u), (1.0 - smoothstep(0.85, 1.05, edge)) * seen);
    } else {
      // Swallowed: the rim flashes and a faint ring runs outwards.
      float a = t - INFALL_SECONDS;
      float level = smoothstep(0.0, 0.08, a) * exp(-2.2 * a);
      diskHeat += level;
      float rim = r - 1.04 * R;
      float ring = r - R - 0.7 * a;
      color += (vec3(1.0, 0.78, 0.45) * exp(-rim * rim * 7000.0) * 0.8 + vec3(1.0, 0.5, 0.2) * exp(-ring * ring * 700.0) * 0.22) * level * open;
    }
  }
  return color;
}

// Two jets out of the hole's poles, square to the disk. `d` = from its middle.
vec3 holeJets(vec3 color, vec2 d, float open) {
  float hold = surgeHold();
  float t = surge.y;
  float R = uHoleArea.z;
  float r = length(d);
  vec2 axis = vec2(-sin(uSpinAngle), cos(uSpinAngle));
  float along = dot(d, axis);
  float far = abs(along);
  float across = dot(d, vec2(axis.y, -axis.x));
  // Charging: the sky darkens, the poles kindle.
  color *= 1.0 - 0.35 * hold * smoothstep(R, 2.5 * R, r) * open;
  float pole = far - R;
  color += vec3(0.5, 0.7, 1.0) * exp(-across * across * 1100.0 - pole * pole * 260.0) * hold * 0.9 * open;
  if (surge.z <= 0.0) return color;

  float level = surge.z * smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.5 * uBurstLifeSec, 0.92 * uBurstLifeSec, t));
  float front = 0.8 * R + 1.5 * (1.0 - exp(-2.6 * t));
  float on = (1.0 - smoothstep(front - 0.14, front, far)) * smoothstep(0.8 * R, 1.15 * R, far) * exp(-0.8 * far);
  float w = 0.014 + 0.055 * max(far - 0.8 * R, 0.0);
  float c = across / w;
  // Plasma racing outwards, and two strands wound around it.
  float flow = noise(vec2(c * 1.4 + step(0.0, along) * 9.0, far * 10.0 - t * 11.0));
  float coil = 0.95 * sin(far * 24.0 - t * 13.0);
  float strands = exp(-(c - coil) * (c - coil) * 26.0) + exp(-(c + coil) * (c + coil) * 26.0);
  vec3 jet = vec3(0.88, 0.94, 1.0) * exp(-c * c * 9.0) * 1.3
           + vec3(0.32, 0.45, 1.0) * exp(-c * c) * (0.3 + 0.9 * flow)
           + vec3(0.7, 0.42, 1.0) * strands * 0.4;
  color += jet * on * level * open;
  // Letting go: a flash round the rim, and the wave of bent space catches the light.
  float rim = r - R;
  float ring = rim - 1.1 * t;
  color += vec3(0.6, 0.75, 1.0) * exp(-rim * rim * 200.0) * surge.z * exp(-4.5 * t) * smoothstep(0.0, 0.06, t) * 0.6 * open;
  color += vec3(0.4, 0.55, 1.0) * exp(-ring * ring * 900.0 - 1.8 * t) * surge.z * 0.35 * open;
  // Rocks in front catch the jets' blue light.
  return color + color * vec3(0.45, 0.75, 1.6) * level * exp(-1.2 * abs(across)) * (1.0 - open);
}

// The disk breathes and hot clumps go round in it, turning the way uSpin does.
vec3 accretion(vec3 color, vec2 uv, float luma) {
  vec2 d = toDisk(uv);
  float body = (1.0 - smoothstep(0.9, 1.2, length(d))) * smoothstep(0.12, 0.5, luma);
  float hot = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 q = d - rotate(vec2(0.92 - 0.17 * fi, 0.0), uTime * (0.5 + 0.2 * fi) + fi * 2.1);
    hot += exp(-dot(q, q) * 10.0);
  }
  float breath = 0.5 + 0.5 * sin(uTime * 0.7) * sin(uTime * 0.43 + 1.0);
  return color + color * body * (0.5 * hot + 0.15 * breath) * uAccretion;
}

// ---- The window of a spaceship ----
// What's outside: farther than the frame, above the console.
float outsideShip(vec2 uv, float depth) {
  return (1.0 - smoothstep(0.3, 0.42, depth)) * step(uPowerArea.w, uv.y);
}

// The console at work, and lightning in the storm down there.
vec3 cockpit(vec3 color, vec2 uv, float depth, float luma) {
  float cyan = smoothstep(0.08, 0.35, color.b - color.r);
  vec2 q = (uv - uRadarArea.xy) / max(uRadarArea.zw, 0.001);
  float r = length(q);
  // Graphs on the screens beside the radar jump.
  float screens = step(abs(q.y), 1.0) * smoothstep(1.7, 1.9, abs(q.x));
  color *= 1.0 + cyan * screens * (noise(vec2(floor(uv.x * 170.0) * 0.7, uTime * 3.0)) - 0.45) * 0.9 * uCockpit;
  if (r < 1.0) {
    // The radar's sweep, clockwise, and what it finds.
    float lag = fract(atan(q.y, q.x + 0.0001) / 6.28318 + 0.25 * uTime);
    float light = exp(-6.0 * lag) * 0.4 * (1.0 - smoothstep(0.9, 1.0, r));
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 at = rotate(vec2(0.4 + 0.18 * fi, 0.0), 1.0 + 2.3 * fi);
      vec2 f = q - at;
      light += exp(-dot(f, f) * 260.0) * exp(-4.0 * fract(atan(at.y, at.x) / 6.28318 + 0.25 * uTime)) * 1.2;
    }
    color += vec3(0.25, 0.85, 1.0) * light * uCockpit;
  }
  float slot = floor(uTime / 2.7);
  float since = uTime - slot * 2.7;
  vec2 f = (uv - uStormAt - 0.12 * (vec2(hash(vec2(slot, 2.0)), hash(vec2(slot, 5.0))) - 0.5)) * vec2(1.0, TALL);
  float bolt = exp(-8.0 * since) * (0.6 + 0.4 * sin(since * 60.0)) * exp(-dot(f, f) * 420.0);
  return color + vec3(0.7, 0.8, 1.0) * bolt * (0.15 + smoothstep(0.2, 0.6, luma)) * outsideShip(uv, depth) * uCockpit;
}

// Tap the planet: night spreads over it from uHomeAt and its cities light up, then day comes back the same way.
vec3 cityLights(vec3 color, vec2 uv, float depth, float luma) {
  float night = 0.0;
  float edge = 0.0;
  float r = length((uv - uHomeAt) * vec2(1.0, TALL));
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    float t = b.z - uBurstRiseSec;
    if (spaceTap[i] < 0.5 || t <= 0.0 || length((b.xy - uGlobeArea.xy) / max(uGlobeArea.zw, 0.001)) > 1.05) continue;
    float out1 = 0.55 * t - r;
    float back = 0.55 * (t - uBurstLifeSec + 1.8) - r;
    float end = 1.0 - smoothstep(uBurstLifeSec - 0.3, uBurstLifeSec, t);
    night = max(night, smoothstep(0.0, 0.12, out1) * (1.0 - smoothstep(0.0, 0.12, back)) * end);
    edge = max(edge, (exp(-out1 * out1 * 1500.0) + 0.6 * exp(-back * back * 1500.0) * step(0.0, back + r)) * end);
    clearGlass = max(clearGlass, 0.8 * smoothstep(0.0, 0.4, t) * end);
  }
  if (night + edge <= 0.0) return color;
  float globe = (1.0 - smoothstep(0.96, 1.0, length((uv - uGlobeArea.xy) / max(uGlobeArea.zw, 0.001)))) * outsideShip(uv, depth);
  float around = dot(texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
  float land = smoothstep(-0.04, 0.06, color.r - color.b) * (1.0 - smoothstep(0.6, 0.8, luma));
  // The lights in the picture, then towns and the roads between them, more where people live close together.
  float lights = 1.6 * smoothstep(0.1, 0.35, luma - around) * smoothstep(0.1, 0.3, color.r - color.b);
  vec2 q = vec2(uv.x, uv.y * TALL);
  float busy = smoothstep(0.3, 0.7, noise(q * 13.0 + 4.0)) + 0.6 * exp(-r * r * 60.0);
  vec2 cell = floor(q * 105.0);
  float h = hash(cell + 17.0);
  vec2 f = fract(q * 105.0) - 0.3 - 0.4 * vec2(h, hash(cell + 29.0));
  lights += land * busy * (step(0.45, h) * exp(-dot(f, f) * 22.0) * (0.8 + 0.2 * sin(uTime * (2.0 + 3.0 * h) + h * 40.0))
                         + 0.4 * (1.0 - smoothstep(0.0, 0.07, abs(noise(q * 34.0) - 0.5))));
  vec3 dark = color * vec3(0.22, 0.28, 0.45) + vec3(1.0, 0.72, 0.32) * lights;
  color = mix(color, dark, night * globe * uCityLights);
  return color + vec3(1.0, 0.8, 0.45) * edge * globe * 0.35 * uCityLights;
}

// Hold the console, let go: a jump through space. The planet rushes past; at the end it comes up again from afar.
// `g` = the point on the planet's layer.
vec3 warpDrive(vec3 color, vec2 uv, vec2 g, float depth) {
  float hold = surgeHold();
  float view = outsideShip(uv, depth);
  vec2 d = (g - uGlobeArea.xy) * vec2(1.0, TALL);
  float r = length(d);
  float over = 0.0;
  if (surge.x > 0.0) {
    // Charging: rings of light close in.
    float ring = r - 0.6 * (1.0 - fract(uTime * 0.9));
    color += vec3(0.35, 0.65, 1.0) * exp(-ring * ring * 500.0) * surge.x * 0.3 * view * uWarp;
  }
  if (surge.z > 0.0) {
    const float LEAVE = 0.45;
    const float ARRIVE = 1.1;
    float t = surge.y;
    float there = LEAVE + 2.6 * surge.z; // when it arrives
    float a = clamp((t - there) / ARRIVE, 0.0, 1.0);
    over = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.85, 1.0, a));
    float near = smoothstep(0.0, LEAVE, t);
    float size = t < there ? mix(1.0, 0.25, near * near) : exp(3.7 * pow(1.0 - a, 2.5));
    vec2 q = (g - uGlobeArea.xy) / max(uGlobeArea.zw, 0.001) * size;
    float len = length(q);
    vec3 globe = texture2D(uImage, uGlobeArea.xy + q * min(1.0, 1.15 / max(len, 0.001)) * uGlobeArea.zw).rgb;
    float solid = (1.0 - smoothstep(1.0, 1.1, len)) * (t < there ? 1.0 - smoothstep(0.15, LEAVE, t) : smoothstep(0.0, 0.15, a));

    // The tunnel: clouds of light, and stars drawn out into lines.
    float fast = smoothstep(0.05, LEAVE, t) * (1.0 - smoothstep(0.0, 0.45, a));
    vec3 space = vec3(0.004, 0.008, 0.025);
    float cloud = noise(d / max(r, 0.001) * 3.0 + 2.5 * log(r + 0.02) - t * 6.0);
    space += vec3(0.1, 0.25, 0.75) * cloud * cloud * smoothstep(0.02, 0.5, r) * fast;
    float turn = atan(d.y, d.x + 0.00001) / 6.28318 + 0.5;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float n = 70.0 + 46.0 * fi;
      float cell = min(floor(turn * n), n - 1.0);
      float h = hash(vec2(cell, fi + 3.0));
      float way = fract(hash(vec2(fi + 8.0, cell)) + t * (0.7 + 0.8 * h));
      float head = 0.02 + 1.1 * way * way;
      float tail = head * (1.0 - (0.04 + 0.5 * fast));
      float side = (turn * n - cell - 0.5) / n * 6.28318 * r / (0.0014 + 0.0035 * way);
      float line = smoothstep(tail, head, r) * step(r, head) * exp(-side * side);
      space += mix(vec3(0.55, 0.75, 1.0), vec3(1.0), h) * line * (0.4 + 1.2 * way) * step(0.25, h);
    }
    float jump = (t - LEAVE) * 9.0;
    float land = (t - there) * 9.0;
    space += vec3(0.7, 0.85, 1.0) * (exp(-r * r * 45.0) * 0.5 * fast + 0.4 * (exp(-jump * jump) + exp(-land * land)) * exp(-r * 2.0));
    color = mix(color, mix(space, globe, solid), over * view * uWarp);
    // Its light falls into the ship.
    color += color * vec3(0.3, 0.6, 1.2) * over * fast * (0.6 + 0.5 * noise(vec2(t * 11.0, uv.x * 3.0))) * (1.0 - view) * uWarp;
    clearGlass = max(clearGlass, over);
  }
  // Red alert: the ship's blue lights turn red and pulse.
  float alert = max(hold, over) * smoothstep(0.08, 0.35, color.b - color.r) * (1.0 - view) * uWarp;
  vec3 red = vec3(max(color.g, color.b), 0.2 * color.g, 0.25 * color.r) * (0.8 + 0.3 * sin(uTime * 8.0));
  return mix(color, red, min(alert, 1.0));
}

// ---- Deep space (uNightLights, uPlanetGlow, uSupernova, uCrystalBreath, uCrystalPulse, uAurora, uRingFlow, uRingPulse, uMeteors) ----
vec2 chargeAt = vec2(0.5);  // the finger that charges
vec2 surgeAt = vec2(0.5);   // where the surge was let go
float surgeSwipe = 0.0;     // 1 = it was a swipe
float holdPower[4];         // how much of a full hold each released burst was

bool onArea(vec2 at, vec4 area) {
  return length((at - area.xy) / (area.zw + 0.025)) < 1.0;
}
// On the ringed planet, or its rings.
bool onRings(vec2 at) {
  float r = length(toDisk(at));
  return onArea(at, uGlobeArea) || (r > 0.9 && r < uRingSize * 1.05);
}

void sortDeep() {
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    spaceTap[i] = 0.0;
    holdPower[i] = 0.0;
    if (b.w <= 0.0) continue;
    bool drag = dragged(b);
    float power = drag ? 0.0 : surgePower(b);
    if (b.z < 0.0) {
      if (power > surge.x) {
        surge.x = power;
        chargeAt = b.xy;
      }
      continue;
    }
    holdPower[i] = power;
    if (!drag && power <= 0.0) spaceTap[i] = 1.0;
    if (uMeteors > 0.0) power = drag ? 0.5 : max(power, onRings(b.xy) ? 0.0 : 0.15);
    // The strongest one counts, of equals the newest: a tap doesn't cut off a shower.
    float t = b.z - uBurstRiseSec;
    if (power > 0.0 && t < uBurstLifeSec && (power > surge.z + 0.01 || (power > surge.z - 0.01 && t < surge.y))) {
      surge = vec3(surge.x, t, power);
      surgeAt = b.xy;
      surgeSwipe = drag ? 1.0 : 0.0;
    }
  }
}

// Exploding stars: a small one from a tap on the open sky, a supernova from a hold. `p` = the point on the bursts' layer.
vec3 supernova(vec3 color, vec2 p, float open) {
  if (surge.x > 0.0) {
    // The star collapses: the sky goes dark, light is drawn in.
    vec2 d = (p - chargeAt) * vec2(1.0, TALL);
    float r = length(d);
    float ring = r - 0.4 * (1.0 - fract(uTime * 0.9));
    color *= 1.0 - 0.55 * surge.x * open;
    color += (vec3(0.65, 0.75, 1.0) * exp(-ring * ring * 700.0) * 0.25 * smoothstep(0.0, 0.1, r)
            + vec3(1.0, 0.92, 0.85) * (exp(-r * r * mix(500.0, 5000.0, surge.x)) + 0.25 * exp(-r * 16.0))) * surge.x * open;
  }
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    float t = b.z - uBurstRiseSec;
    if (b.w <= 0.0 || t <= 0.0 || spaceTap[i] + holdPower[i] <= 0.0) continue;
    if (spaceTap[i] > 0.5 && (onArea(b.xy, uPlanetBig) || onArea(b.xy, uPlanetMid) || onArea(b.xy, uPlanetSmall) || b.y < 1.0 - uHorizon)) continue;
    float power = max(holdPower[i], 0.1);
    vec2 d = (p - b.xy) * vec2(1.0, TALL);
    float r = length(d);
    float seed = fract(b.x * 7.3 + b.y * 3.7) * 10.0;
    float end = 1.0 - smoothstep(0.5 * uBurstLifeSec, 0.97 * uBurstLifeSec, t);
    // The shell: torn gas, blue inside, gold, pink outside.
    float grow = 1.0 - exp(-1.2 * t);
    float size = 0.005 + mix(0.05, 0.5, power) * grow;
    float x = (r - size) / (0.012 + 0.26 * size);
    vec2 way = d / max(r, 0.001);
    float torn = noise(way * 4.0 + seed + r * 5.0 / (0.2 + size) - grow * 2.0);
    float fine = noise(d * mix(120.0, 34.0, power) + seed);
    float gas = exp(-1.4 * x * x) * (0.2 + 1.1 * torn) * (0.5 + 0.9 * fine) + 0.12 * (1.0 - smoothstep(-1.0, 0.0, x)) * fine;
    vec3 tint = mix(vec3(0.25, 0.75, 1.0), mix(vec3(1.0, 0.75, 0.4), vec3(1.0, 0.3, 0.6), smoothstep(-0.2, 1.0, x)), smoothstep(-1.4, -0.2, x));
    float shock = r - 1.35 * size;
    vec3 light = tint * gas * (0.35 + 0.65 * exp(-0.8 * t)) + vec3(0.6, 0.75, 1.0) * exp(-shock * shock * 5000.0) * 0.3 * exp(-1.2 * t);
    // The flash, and the star left behind.
    float flash = smoothstep(0.0, 0.06, t) * exp(-4.5 * t);
    float rays = exp(-abs(d.x) * 13.0 - abs(d.y) * 500.0) + exp(-abs(d.y) * 13.0 - abs(d.x) * 500.0);
    light += vec3(1.0, 0.95, 0.92) * flash * (exp(-r * mix(45.0, 6.0, power)) * 0.9 + rays * mix(0.4, 1.0, power));
    light += vec3(0.75, 0.87, 1.0) * exp(-r * r * 12000.0) * (0.75 + 0.25 * sin(uTime * 9.0));
    color += light * end * smoothstep(0.0, 0.04, t) * open;
    color += color * vec3(1.1, 0.75, 1.0) * holdPower[i] * smoothstep(0.0, 0.06, t) * exp(-2.0 * t) * 0.8 * (1.0 - open); // the planets catch it
  }
  return color;
}

// The air around a planet lights up. `at` = the tap, `level` = how much is left of it.
vec3 planetHalo(vec3 color, vec2 base, vec2 k, float depth, vec4 area, vec2 at, float t, float level) {
  if (!onArea(at, area)) return vec3(0.0);
  float layer = texture2D(uDepth, area.xy).r;
  float r = length((base + k * (layer - uFocusDepth) - area.xy) / max(area.zw, 0.001));
  vec3 own = texture2D(uBlur, area.xy).rgb;
  own = mix(own / max(max(own.r, max(own.g, own.b)), 0.05), vec3(0.6, 0.8, 1.0), 0.35);
  float rim = exp(-abs(r - 1.0) * (r > 1.0 ? 5.0 : 9.0));
  float wave = r - 1.0 - 1.1 * t;
  vec3 sum = own * (0.75 * rim + 0.35 * exp(-wave * wave * 40.0) * exp(-1.2 * t)) + color * (1.0 - smoothstep(0.95, 1.0, r)) * 0.7;
  return sum * level * (1.0 - smoothstep(layer + 0.1, layer + 0.2, depth));
}
vec3 planetGlow(vec3 color, vec2 uv, vec2 base, vec2 k, float depth, float luma) {
  vec3 sum = vec3(0.0);
  float earth = 1.0 - smoothstep(1.0 - uHorizon - 0.01, 1.0 - uHorizon, uv.y);
  float warm = smoothstep(0.05, 0.25, color.r - color.b) * smoothstep(0.15, 0.45, luma);
  for (int i = 0; i < 4; i++) {
    vec4 b = uBursts[i];
    float t = b.z - uBurstRiseSec;
    if (spaceTap[i] < 0.5 || t <= 0.0) continue;
    float level = smoothstep(0.0, 0.2, t) * exp(-1.1 * max(t - 0.3, 0.0)) * (1.0 - smoothstep(0.8 * uBurstLifeSec, uBurstLifeSec, t));
    if (b.y < 1.0 - uHorizon && !onArea(b.xy, uPlanetBig)) {
      // The planet below: its cities light up from the finger outwards, and its thin air with them.
      float x = 0.65 * t - length((base + k * (uBurstDepth - uFocusDepth) - b.xy) * vec2(1.0, TALL));
      float lit = smoothstep(0.0, 0.1, x) * exp(-1.2 * max(x, 0.0));
      sum += ((color * 2.2 + vec3(0.5, 0.3, 0.1)) * warm * lit + color * vec3(0.4, 0.6, 1.0) * exp(-x * x * 200.0) * 0.8) * earth * (1.0 - smoothstep(0.7 * uBurstLifeSec, uBurstLifeSec, t));
    } else {
      sum += planetHalo(color, base, k, depth, uPlanetBig, b.xy, t, level)
           + planetHalo(color, base, k, depth, uPlanetMid, b.xy, t, level)
           + planetHalo(color, base, k, depth, uPlanetSmall, b.xy, t, level);
    }
  }
  return color + sum;
}

// Glowing crystal: blue to violet and bright, not the sky.
float crystalMask(vec3 color, float depth) {
  float low = min(color.r, min(color.g, color.b));
  return smoothstep(0.35, 0.75, color.b) * smoothstep(0.1, 0.35, color.b - low) * smoothstep(-0.05, 0.1, color.b - color.r)
       * smoothstep(0.03, 0.06, depth);
}
// `p` = the point on the bursts' layer.
vec3 crystals(vec3 color, vec2 uv, vec2 p, vec2 base, vec2 k, float depth, float luma) {
  float gem = crystalMask(color, depth);
  vec3 own = color;
  if (uCrystalBreath > 0.0) {
    // Each breathes in its own time.
    float breath = 0.5 + 0.5 * sin(uTime * 1.1 + 14.0 * noise(vec2(uv.x, uv.y * TALL) * 6.0));
    color += own * gem * (0.65 * breath * breath - 0.12) * uCrystalBreath;
  }
  if (uCrystalPulse > 0.0) {
    for (int i = 0; i < 4; i++) {
      vec4 b = uBursts[i];
      float t = b.z - uBurstRiseSec;
      if (b.w <= 0.0 || spaceTap[i] < 0.5 || t <= 0.0) continue;
      // Light runs from crystal to crystal, over the ground between them.
      float x = 0.55 * t - length((p - b.xy) * vec2(1.0, TALL));
      float front = exp(-x * x * 900.0);
      float lit = smoothstep(0.0, 0.04, x) * exp(-3.0 * max(x, 0.0));
      float end = 1.0 - smoothstep(2.2, 3.2, t);
      color += ((own * 1.4 * lit + vec3(0.55, 0.9, 1.0) * front * 0.5) * gem
              + own * vec3(0.6, 1.1, 1.3) * front * 1.1 * exp(-0.7 * t) * smoothstep(0.03, 0.1, depth)) * end * uCrystalPulse;
    }
  }
  if (uAurora > 0.0) {
    float hold = surgeHold();
    color = color * (1.0 - 0.4 * hold * (1.0 - gem) * uAurora) + own * gem * hold * 1.3 * uAurora;
    if (surge.z > 0.0) {
      float t = surge.y;
      float level = surge.z * (1.0 - smoothstep(0.65 * uBurstLifeSec, uBurstLifeSec, t)) * uAurora;
      // A beam from the biggest crystal's tip.
      vec2 d = p - uCrystalAt;
      float beam = (exp(-d.x * d.x * 16000.0) + 0.35 * exp(-d.x * d.x * 900.0)) * smoothstep(-0.01, 0.02, d.y) * (1.0 - smoothstep(2.2 * t - 0.1, 2.2 * t, d.y));
      color += vec3(0.55, 1.0, 0.95) * beam * exp(-1.3 * t) * surge.z * uAurora;
      // Where it meets the sky, curtains of light spread to both sides.
      vec2 s = base - k * uFocusDepth;
      float spread = 1.0 * max(t - 0.2, 0.0);
      float wide = 1.0 - smoothstep(spread - 0.2, spread, abs(s.x - uCrystalAt.x));
      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float foot = 1.0 - uHorizon + 0.03 + 0.065 * fi + 0.022 * sin(s.x * 6.0 + uTime * 0.5 + fi * 2.0) + 0.05 * (noise(vec2(s.x * 3.5 + fi * 9.0, uTime * 0.25)) - 0.5);
        float h = s.y - foot;
        float ray = 0.35 + 0.95 * noise(vec2((s.x + 0.03 * sin(h * 14.0 + fi)) * 36.0, uTime * 0.8 + fi * 5.0));
        float curtain = smoothstep(-0.012, 0.016, h) * exp(-max(h, 0.0) * (11.0 - 2.0 * fi)) * ray;
        color += mix(vec3(0.12, 0.95, 0.65), vec3(0.55, 0.3, 1.0), smoothstep(0.0, 0.2, h)) * curtain * wide * level * 0.6 * (1.0 - smoothstep(0.02, 0.05, depth));
      }
      // Its light on the land.
      color += own * vec3(0.05, 0.5, 0.4) * wide * level * 0.5 * smoothstep(0.03, 0.1, depth);
    }
  }
  return color;
}

// The rings of the planet in uGlobeArea: from the ellipse uSpinArea (their inner edge, turned by uSpinAngle) out to uRingSize times it.
vec3 planetRings(vec3 color, vec2 uv, vec2 p, float depth, float luma) {
  vec2 d = toDisk(uv);
  float r = length(d);
  float band = smoothstep(1.0, 1.08, r) * (1.0 - smoothstep(0.94 * uRingSize, uRingSize, r));
  // Behind the planet, and what stands in front.
  band *= 1.0 - step(0.0, d.y) * (1.0 - smoothstep(0.97, 1.0, length((uv - uGlobeArea.xy) / max(uGlobeArea.zw, 0.001))));
  float open = burstOpen(depth);
  band *= open;
  vec2 way = d / max(r, 0.001);
  vec3 own = color;
  if (uRingFlow > 0.0 && band > 0.0) {
    // Ice and dust go round, the inner lanes faster.
    float lane = floor(r * 15.0);
    vec2 q = rotate(way, -uTime * 0.16 / pow(max(r, 1.0), 1.5) + lane * 1.7);
    float flow = noise(q * 7.0 + lane * 3.1);
    float glint = smoothstep(0.8, 0.93, noise(q * 60.0 + lane * 5.3));
    color += own * band * ((flow - 0.45) * 0.8 + 2.2 * glint) * uRingFlow;
  }
  if (uRingPulse > 0.0) {
    for (int i = 0; i < 4; i++) {
      vec4 b = uBursts[i];
      float t = b.z - uBurstRiseSec;
      if (b.w <= 0.0 || spaceTap[i] < 0.5 || t <= 0.0) continue;
      if (!onRings(b.xy)) continue;
      // Light runs round both ways and meets on the far side; a soft wave goes over the planet.
      vec2 from = toDisk(b.xy);
      float turn = acos(clamp(dot(way, from / max(length(from), 0.001)), -1.0, 1.0));
      float x = 2.0 * t - turn;
      float lit = exp(-x * x * 26.0) + 0.6 * smoothstep(0.0, 0.2, x) * exp(-1.6 * max(x, 0.0));
      float over = length((p - b.xy) * vec2(1.0, TALL)) - 0.45 * t;
      float globe = (1.0 - smoothstep(0.97, 1.0, length((uv - uGlobeArea.xy) / max(uGlobeArea.zw, 0.001)))) * open * (1.0 - band);
      float end = 1.0 - smoothstep(2.2, 3.2, t);
      color += (own * vec3(2.0, 1.6, 1.1) + vec3(0.5, 0.36, 0.18) * smoothstep(0.03, 0.2, luma)) * lit * band * end * uRingPulse
             + own * exp(-over * over * 160.0) * globe * 0.7 * exp(-0.8 * t) * uRingPulse;
    }
  }
  return color;
}

// Meteors: one from a tap, some the way of a swipe, a shower after a hold. They light up the visor and the ground.
vec3 meteors(vec3 color, vec2 uv, vec2 p, float depth, float luma) {
  float near = smoothstep(uBurstDepth + 0.1, uBurstDepth + 0.25, depth);
  float land = 1.0 - smoothstep(1.0 - uHorizon - 0.01, 1.0 - uHorizon + 0.02, uv.y);
  float open = (1.0 - near) * smoothstep(1.0 - uHorizon, 1.0 - uHorizon + 0.06, uv.y);
  if (surge.x > 0.0) {
    // Charging: the stars grow brighter, a light gathers under the finger.
    vec2 d = (p - chargeAt) * vec2(1.0, TALL);
    float around = dot(texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    color += (color * 2.5 * smoothstep(0.08, 0.3, luma - around) * (1.0 - smoothstep(0.1, 0.25, around))
            + vec3(0.6, 0.75, 1.0) * (exp(-dot(d, d) * 1800.0) + 0.2 * exp(-length(d) * 14.0))) * surge.x * open;
  }
  if (surge.z <= 0.0) return color;
  float t = surge.y;
  float seed = fract(surgeAt.x * 7.3 + surgeAt.y * 3.7) * 10.0;
  float count = surgeSwipe > 0.5 ? 9.0 : (surge.z < 0.2 ? 1.0 : 6.0 + 12.0 * surge.z);
  vec2 main = surgeSwipe > 0.5 ? strokeWay(surgeAt) : vec2(-0.75, -0.66);
  vec2 q = p * vec2(1.0, TALL);
  vec2 sky = vec2(0.5, (1.0 - 0.5 * uHorizon) * TALL);
  float level = 0.0;
  for (int i = 0; i < 18; i++) {
    float fi = float(i);
    if (fi >= count) break;
    float h = hash(vec2(fi + 1.0, seed));
    float h2 = hash(vec2(seed + 3.0, fi + 6.0));
    float u = (t - 0.1 * fi - 0.15 * h * min(fi, 1.0)) / (0.65 + 0.4 * h2);
    if (u <= 0.0 || u >= 1.0) continue;
    vec2 way = rotate(main, (h - 0.5) * 0.14);
    vec2 side = vec2(-way.y, way.x);
    // The first from the finger, the others from all over that side of the sky.
    vec2 from = i == 0 ? surgeAt * vec2(1.0, TALL) : sky - way * (0.35 + 0.25 * h) + side * (fract(h2 + fi * 0.382) - 0.5) * 1.1;
    vec2 d = q - from - way * (0.65 + 0.35 * h) * u;
    float behind = -dot(d, way);
    float across = dot(d, side);
    float glow = sin(3.14159 * u) * (0.6 + 0.6 * h2);
    float tail = step(0.0, behind) * exp(-behind * (9.0 + 6.0 * h)) * (exp(-across * across * 160000.0) + 0.25 * exp(-across * across * 9000.0));
    float head = exp(-dot(d, d) * 26000.0) + 0.35 * exp(-dot(d, d) * 1600.0);
    color += (mix(vec3(0.7, 0.86, 1.0), vec3(1.0, 0.82, 0.6), step(0.7, h)) * tail + vec3(1.0, 0.97, 0.9) * head) * glow * open;
    level += glow;
  }
  level = min(level, 2.5) * mix(0.4, 1.0, surge.z);
  vec2 v = (uv - uVisorAt) * vec2(1.0, TALL);
  color += (vec3(1.0, 0.85, 0.6) * exp(-dot(v, v) * 2600.0) * 0.4 + color * vec3(0.35, 0.5, 0.8) * 0.35) * level * near;
  return color + color * vec3(0.35, 0.5, 0.8) * level * 0.25 * land * (1.0 - near);
}

void main() {
  snowTime = uTime;
  if (uTimeStop > 0.0) stopTime();
  // A hovering car fits the screen by itself (carFit): the picture behind it just covers it.
  float fit = uHover > 0.0 ? 0.0 : uFit;
  // ---- Framing ----
  // Size of the screen in image UV: cover the screen, zoomed in by uZoom.
  vec2 win = uCover / uZoom;
  float shift = uMovement * max(uFocusDepth, 1.0 - uFocusDepth); // largest parallax shift, either way
  // Smart fit: the subject plus the parallax shift on each side, but no further than the
  // image edges (a subject touching an edge already ends there).
  vec2 keepLo = max(uSubject.xy - shift, 0.0);
  vec2 keepHi = min(uSubject.zw + shift, 1.0);
  // Zoom out until that fits.
  vec2 need = keepHi - keepLo;
  win *= mix(1.0, max(1.0, max(need.x / win.x, need.y / win.y)), fit);
  float carSize = carFit(win.x);
  win /= uUnlock;
  vec2 halfSize = 0.5 * win;
  // Centre on the focus point, but keep `shift` of image past the screen edges when there's room.
  vec2 limit = min(halfSize + shift, vec2(0.5));
  vec2 center = clamp(uFocus, limit, 1.0 - limit);
  // Smart fit: then move just enough to keep the whole subject on screen (centre it if it
  // can't fit, which only happens during the unlock zoom).
  vec2 lo = keepHi - halfSize;
  vec2 hi = keepLo + halfSize;
  vec2 keep = mix(clamp(center, min(lo, hi), max(lo, hi)), 0.5 * (keepLo + keepHi), step(hi, lo));
  center = mix(center, keep, fit);
  vec2 base = (vUv - 0.5) * win + center;
  vec2 k = uOffset * uMovement; // shift per unit of (depth - uFocusDepth)
  // Unlock zoom in depth: while it settles, near things are a little larger than far ones too,
  // like a camera pulling back. A shift outwards from the centre, so the march handles it like
  // the tilt. It fades with uUnlock, as does the extra zoom that keeps it inside the edges.
  k -= (base - center) * (UNLOCK_DEPTH * (uUnlock - 1.0));

  float gap;
  vec2 behind;
  vec2 uv = parallaxUv(base, k, gap, behind);

  float depth = texture2D(uDepth, uv).r;

  // ---- Hovering car: marched again at its own pose, over a background without it ----
  float car = 0.0;
  float plate = 0.0;
  vec2 carBase = base;
  if (uHover > 0.0) {
    carBase = carPoint(base, k, carSize);
    vec2 f = abs(carBase + k * (CAR_DEPTH - uFocusDepth) - uCarArea.xy) / max(uCarArea.zw, 0.001);
    if (max(f.x, f.y) < 1.2) {
      float carGap;
      vec2 carBehind;
      vec2 carUv = parallaxUv(carBase, k, carGap, carBehind);
      float carDepth = texture2D(uDepth, carUv).r;
      car = carMask(carUv, carDepth);
      if (car > 0.5) {
        uv = carUv;
        depth = carDepth;
        gap = carGap;
        behind = carBehind;
      }
    }
    plate = carPlate(uv);
    if (car < 0.5 && plate > gap) {
      gap = plate;
      behind = uv;
    }
    if (car < 0.5 && carNear(uv) > 0.5) {
      // Where it was in the picture, and isn't now.
      depth = carBehind(base);
      behind = base + k * (depth - uFocusDepth);
      uv = behind;
      gap = 1.0;
    }
  }

  // ---- Moving parts of the picture: where to read the image ----
  // uvA, or for spin and fall a cross-fade of uvA and uvB (by mixB).
  vec2 uvA = uv;
  vec2 uvB = uv;
  float mixB = 0.0;
  float rippleMask = 0.0;
  float foam = 0.0;
  vec4 pane = vec4(0.0); // rain on glass: read offset, coverage, shade
  float rings = uRings[0].w + uRings[1].w + uRings[2].w + uRings[3].w + uRings[4].w + uRings[5].w;
  float crest = 0.0; // rings on wet ground: how much they catch the light
  // Bursts from touches, on their own layer.
  float bursts = uBursts[0].w + uBursts[1].w + uBursts[2].w + uBursts[3].w;
  vec2 burstAt = base + k * (uBurstDepth - uFocusDepth);
  if (bursts * (uInfall + uJets + uWarp + uCityLights) > 0.0) sortSpace();
  if (bursts * (uPlanetGlow + uSupernova + uCrystalPulse + uAurora + uRingPulse + uMeteors) > 0.0) sortDeep();
  float bending = min(bursts, 1.0) * (uTapRipple + uGravity + uJets) + uTouch.z * uWake;
  float splash = 0.0; // rings from a tap or a finger: how much they catch the light
  if (uRipple + uDrift + uSpin + uFall + uGlass + uWind + rings + bending > 0.0) {
    vec2 shift = vec2(0.0);
    // The picture as it is here, for the masks below.
    vec3 plain = texture2D(uImage, uv).rgb;
    if (uRipple > 0.0) {
      // On the water around a pixel, not just the pixel: bright reflections (a moon path) aren't
      // blue themselves, but the water around them is.
      vec3 around = texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb;
      rippleMask = max(waterMask(plain, depth), min(waterMask(around, depth) * 1.5, 1.0));
      shift += rippleShift(uv, depth) * rippleMask * uRipple;
    }
    if (uDrift > 0.0) {
      vec2 flow = driftShift(uv) * (1.0 - smoothstep(0.06, 0.16, depth)) * uDrift;
      // Not where that would read a near object: its rim would smear into the sky.
      shift += flow * (1.0 - smoothstep(0.06, 0.16, texture2D(uDepth, uv + flow).r));
    }
    if (uWind > 0.0) {
      shift += windShift(uv) * uWind;
    }
    if (uSpin > 0.0) {
      vec2 d = toDisk(uv);
      float r = length(d);
      // Inside the disk, and only what glows: the black hole itself stays put, round.
      float m = (1.0 - smoothstep(0.85, 1.15, r)) * smoothstep(0.04, 0.15, dot(plain, vec3(0.299, 0.587, 0.114)));
      float turn = SPIN_SPEED * uSpin * SPIN_CYCLE / pow(max(r, SPIN_INNER), 1.5); // rad per cycle
      float ph = fract(uTime / SPIN_CYCLE + noise(d * 2.0 + 5.0));
      uvA = mix(uvA, fromDisk(rotate(d, -turn * (ph - 0.5))), m);
      uvB = mix(uvB, fromDisk(rotate(d, -turn * (fract(ph + 0.5) - 0.5))), m);
      mixB = mix(mixB, abs(2.0 * ph - 1.0), m);
    }
    if (uFall > 0.0) {
      foam = fallMask(uv, plain);
      float drop = FALL_SPEED * uFall * FALL_CYCLE; // UV per cycle
      float ph = fract(uTime / FALL_CYCLE + noise(vec2(uv.x * 60.0, uv.y * 4.0)));
      uvA = mix(uvA, uv + vec2(0.0, drop * (ph - 0.5)), foam);
      uvB = mix(uvB, uv + vec2(0.0, drop * (fract(ph + 0.5) - 0.5)), foam);
      mixB = mix(mixB, abs(2.0 * ph - 1.0), foam);
    }
    if (uGlass > 0.0) {
      vec2 f = (uv - uGlassArea.xy) / max(uGlassArea.zw - uGlassArea.xy, 0.001);
      float area = smoothstep(0.0, 0.03, f.x) * smoothstep(0.0, 0.03, 1.0 - f.x)
                 * smoothstep(0.0, 0.03, f.y) * smoothstep(0.0, 0.03, 1.0 - f.y);
      pane = glassDrops(base + k * (GLASS_DEPTH - uFocusDepth)) * area * min(uGlass * 1.5, 1.0);
      shift += pane.xy;
    }
    if (rings > 0.0) {
      vec3 ring = puddleRings(uv, depth);
      shift += ring.xy;
      crest = ring.z;
    }
    if (bending > 0.0) {
      vec3 bent = vec3(0.0);
      if (bursts * (uTapRipple + uGravity) > 0.0) bent += burstShift(burstAt, depth);
      if (uTouch.z * uWake > 0.0) bent += touchWake(base + k * (uTouchDepth - uFocusDepth)) * smoothstep(0.02, 0.1, depth);
      if (bursts * uJets > 0.0) {
        // Only the sky bends: not where it would pull a near rock along.
        vec2 pull = holeShift(base + k * (HOLE_DEPTH - uFocusDepth)) * burstOpen(depth);
        bent.xy += pull * burstOpen(texture2D(uDepth, uv + pull).r);
      }
      shift += bent.xy;
      splash = clamp(bent.z, -1.0, 1.0);
    }
    uvA += shift;
    uvB += shift;
  }

  // Depth of field: sharp at uFocusDepth, softer the further a pixel is from it.
  // (uniform branches: with all of these off it's one plain read, as before)
  vec3 color = sampleImage(uvA, depth);
  if (uSpin + uFall > 0.0) {
    color = mix(color, sampleImage(uvB, depth), mixB);
  }

  // Background layer: in the gaps a tilt opens next to near objects, what's behind them
  // (uniform branch; the read is outside any per-pixel branch, so its mip level is right).
  if (uHasBg > 0.0) {
    float blur = uDof * clamp((abs(depth - uFocusDepth) - DOF_SHARP) / DOF_RAMP, 0.0, 1.0);
    vec3 back = texture2D(uBg, behind + (uvA - uv), sqrt(blur) * DOF_BIAS).rgb; // moving parts move it too
    color = mix(color, back, gap);
  }

  // Boost: the city rushes past, the car stays sharp.
  float rush = uHover > 0.0 ? boostRush() : 0.0;
  // Read on one flat, far layer: the depth's edges would cut hard lines into the blur, here and in the
  // effects below that go by depth.
  vec2 air = base + k * (0.1 - uFocusDepth);
  float rushing = (1.0 - car) * smoothstep(0.0, 0.1, rush);
  if (rush > 0.0) {
    color = mix(color, boostBlur(air, rush), rushing);
    depth = mix(depth, 0.1, rushing);
  }

  // Past the image edge (smart fit, or a zoom too low for the movement): blurred fill,
  // treated as far away so the near-object effects skip it.
  float outside = max(max(-uv.x, uv.x - 1.0), max(-uv.y, uv.y - 1.0));
  float feather = EDGE_FEATHER * fit;
  if (outside > -feather) {
    // (smoothstep needs edge0 < edge1, so no feather in cover mode)
    float t = feather > 0.0 ? smoothstep(-feather, feather, outside) : 1.0;
    color = mix(color, edgeFill(uv, outside), t);
    depth = mix(depth, 0.0, t);
  }
  // ---- Time of day: before the effects, so they take the new light's colours ----
  float ambient = 1.0; // how bright it is, for what's lit by the scene
  float sunUp = 1.0;
  float rim = 0.0; // sky around a figure's edge or between its hairs, which the depth map counts as the figure
  if (uDayNight > 0.0 && uHasBg > 0.0) {
    // That sky stays with the sky, moving as it does, so only the hair itself moves with the figure.
    vec3 behindIt = texture2D(uBg, mirrorUv(uvA)).rgb;
    float matte = skyMatte(texture2D(uImage, mirrorUv(uvA)).rgb, behindIt);
    vec2 far = base - k * uFocusDepth;
    vec2 skyAt = far + driftShift(far) * uDrift + windShift(far) * uWind;
    rim = matte * smoothstep(-0.006, 0.01, uvA.y - 1.0 + uHorizon) * smoothstep(0.04, 0.1, depth) * (1.0 - gap);
    // Half sky, half hair: what the hair alone looks like, then the sky that's really behind it.
    vec3 alone = mix(color, clamp((color - rim * behindIt) / max(1.0 - rim, 0.2), 0.0, 1.0), step(0.02, rim));
    color = mix(alone, texture2D(uBg, mirrorUv(skyAt)).rgb, rim);
    if (uTimeOfDay != 0.0) {
      float above = step(1.0 - uHorizon, uvA.y);
      float open = max(max(matte * above, gap), (1.0 - smoothstep(0.04, 0.1, depth)) * (1.0 - above));
      color = timeOfDay(color, mix(color, alone, step(0.02, rim)), mix(uvA, behind, step(0.5, gap)), skyAt, far, open);
    }
    rim = max(rim, gap * step(1.0 - uHorizon, uvA.y));
    depth *= 1.0 - rim; // the effects below see sky there
    ambient = mix(1.0, 0.4, smoothstep(0.12, 0.85, uTimeOfDay * uDayNight));
    sunUp = 1.0 - smoothstep(0.0, 0.2, abs(uTimeOfDay * uDayNight));
  }
  float luma = dot(color, vec3(0.299, 0.587, 0.114));

  // ---- Clock: painted on the face, before anything that falls in front of it ----
  if (uClock > 0.0) {
    color = clockFace(color, uv);
  }

  // ---- Fireworks: in the sky behind everything, lighting the scene in front as they burst ----
  // (A touch's burst is a firework only on a pack with fireworks: others use uBursts for their own effect.)
  if (uFireworks > 0.0) {
    vec4 fw = allFireworks(base + k * (FW_DEPTH - uFocusDepth));
    float sky = 1.0 - smoothstep(FW_DEPTH, FW_DEPTH + 0.03, depth);
    color = color * (1.0 + 0.7 * fw.a * (1.0 - sky)) + fw.rgb * sky;
  }

  // ---- Glowing water: blue/cyan pixels that aren't sky (sky has depth ~0) ----
  float water = waterMask(color, depth);

  // ---- Tilt light ----
  if (uLight > 0.0) {
    // Not on the painted background around a hovering car, nor while it rushes past: the depth map there
    // still has the car's traces, which would show as scratches.
    float relief = (1.0 - max((1.0 - car) * plate, rushing)) * (1.0 - rim);
    color = mix(color, tiltLight(color, uv, depth, max(water, rippleMask), luma), relief);
  }

  // ---- Ripple: bright reflections on the water glitter as the ripples pass ----
  if (uRipple > 0.0) {
    float glitter = noise(vec2(uv.x * 90.0, uv.y * 400.0) + vec2(uTime * 1.3, -uTime * 2.0));
    color *= 1.0 + rippleMask * smoothstep(0.35, 0.8, luma) * (glitter - 0.4) * 0.9 * uRipple;
  }

  // ---- Rings on wet ground: crests catch the lights around, troughs lose them ----
  if (rings > 0.0) {
    vec3 around = texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb;
    color *= 1.0 + 0.6 * max(crest, -1.0) * step(crest, 0.0);
    color += (color * 1.1 + around * 1.1 + vec3(0.1, 0.13, 0.2)) * max(crest, 0.0);
  }

  // ---- Rings from a tap, and a finger's wake ----
  if (bending > 0.0) {
    color *= 1.0 + 0.35 * min(splash, 0.0);
    color += (color * 0.9 + vec3(0.12, 0.16, 0.22)) * max(splash, 0.0);
  }

  // ---- Fall: streaks of foam running down the falling water ----
  if (uFall > 0.0) {
    float streak = noise(vec2(uv.x * 150.0, uv.y * 6.0 + uTime * 1.2 * uFall));
    color += vec3(0.9, 0.97, 1.0) * pow(streak, 4.0) * foam * 0.35;
  }

  // ---- Rain on glass: each drop's rim and highlight ----
  if (uGlass > 0.0) {
    // Darker rim, a bright highlight, and the water itself catching a little light (so drops
    // show on a dark night sky too, where the view through them is just as dark).
    color *= 1.0 + min(pane.w, 0.0) * 0.8;
    color += vec3(0.9, 0.95, 1.0) * max(pane.w, 0.0) * 0.5 + (color * 0.25 + 0.05) * pane.z;
  }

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

  // ---- Neon pulse: rings of light from a tap ----
  if (bursts * uNeonPulse > 0.0) {
    color += neonPulse(color, burstAt, neon) * uNeonPulse;
  }

  // ---- A light held by the finger ----
  if (uTouch.z * uTouchGlow > 0.0) {
    color = touchLight(color, uv, base + k * (uTouchDepth - uFocusDepth));
  }

  if (bursts * (uMoonGlow + uWaveSurge + uDolphin + uBloodMoon + uStarRain) > 0.0) sortTouches();

  // ---- Glowing sea: a stirred up trail, the moon's light, a surge in the wave ----
  if (uBioTrail + uMoonGlow + uWaveSurge + uStarRain > 0.0) {
    vec3 sea = vec3(0.0);
    if (uBioTrail > 0.0) sea += planktonTrail(color, base + k * (uWipeDepth - uFocusDepth), depth, water) * uBioTrail;
    if (bursts * uMoonGlow > 0.0) sea += moonFlare(color, uv, base - k * uFocusDepth, depth, water, luma) * uMoonGlow;
    if (bursts * uWaveSurge > 0.0) sea += waveSurge(color, uv, base + k * (0.2 - uFocusDepth), depth, water) * uWaveSurge;
    if (bursts * uStarRain > 0.0) sea += starRain(color, base, k, depth) * uStarRain;
    color += sea;
  }
  if (bursts * uDolphin > 0.0) color = dolphins(color, base, k, depth);

  // ---- Flicker: neon signs now and then glitch, warm lamps flicker like flames ----
  if (uFlicker > 0.0) {
    // Not in the sky (depth ~0): a moon or the sun is warm and bright too, but doesn't flicker.
    float lit = smoothstep(0.02, 0.08, depth) * uFlicker;
    vec2 fp = vec2(uv.x * 10.0, uv.y * 18.0);
    vec3 around = texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb;
    float aroundLuma = dot(around, vec3(0.299, 0.587, 0.114));
    // Every 4 s a small soft patch or two (a few % of the picture, new ones each time) buzz for
    // a third of a second: their neon dips a little, a few times. Only lights that glow against
    // a darker area (uBlur is that average) count as neon: lit flowers, awnings and walls next to a
    // lamp are bright and colourful too, but they don't glow, and dimming them read as parts of the
    // picture vanishing. Kept gentle: a deep, fast, wide dim looked like the whole wallpaper dimming.
    float cycle = uTime * 0.25;
    float slot = floor(cycle);
    float zone = smoothstep(0.8, 0.86, noise(fp * 0.6 + vec2(slot * 7.31, slot * 3.17)));
    float emissive = neon * smoothstep(0.12, 0.3, luma - aroundLuma);
    float off = zone * step(fract(cycle), 0.08) * step(0.5, hash(vec2(floor(uTime * 12.0), slot)));
    color = mix(color, color * 0.6, emissive * off * lit);
    // Warm lights (lamps, lanterns) waver softly, the glow around them a little. Smooth across the
    // picture (no block edges on a big lit area), each place on its own rhythm, and slow enough
    // that a big lit area breathes instead of strobing.
    float flame = noise(fp + vec2(uTime * 3.0, 0.0)) * 0.6 + noise(fp * 1.3 + vec2(9.0, uTime * 5.0)) * 0.4;
    float warm = smoothstep(0.55, 0.85, peak) * smoothstep(0.1, 0.3, color.r - color.b);
    float warmAround = smoothstep(0.3, 0.6, aroundLuma) * smoothstep(0.08, 0.25, around.r - around.b);
    color *= 1.0 + (warm * 0.25 + warmAround * 0.08) * (flame - 0.5) * lit;
  }

  // ---- Hovering car: paint, engine and boost ----
  if (uHover > 0.0) {
    color = mix(color, carSurface(color, uv), car);
    color += carGlow(carBase, k) * uHover;
    if (rush > 0.0) color += boostLight(air, rush) * (1.0 - 0.9 * car);
  }

  // ---- Lantern: put out or lit by a tap ----
  float own = 0.0;
  if (uLantern.x > 0.0) {
    float reach = lanternReach(uv, depth);
    color = lanternLight(color, reach);
    own = reach * uLantern.x * (1.0 - clamp(uLantern.y, 0.0, 1.0));
    luma = mix(luma, dot(color, vec3(0.299, 0.587, 0.114)), clamp(uLantern.y, 0.0, 1.0));
  }

  // ---- Power: an overcharge, then a blackout (before the fog, which takes the scene's colours) ----
  float lit = ambient;
  if (uPower.x + uPower.y > 0.0) {
    vec4 power = cityPower(color, uv, depth, neon, luma, own);
    color = power.rgb;
    lit = power.a;
  }

  // ---- Countdown: the city charges up under a held finger ----
  if (uCountdown > 0.0) {
    color = countdownLights(color, uv, depth, luma);
  }

  // ---- Fog: haze drifting sideways, only in the far distance ----
  float far = 1.0 - smoothstep(0.15, 0.55, depth);
  vec2 fogUv = vec2(uv.x * 3.0 + uTime * 0.04, uv.y * 5.0);
  float haze = noise(fogUv) * 0.6 + noise(fogUv * 2.3 - uTime * 0.03) * 0.4;
  vec3 fogColor = color * 0.6 + 0.3 * mix(0.25, 1.0, lit); // a lighter tint of the scene's own colours
  color = mix(color, fogColor, far * haze * uFog * 0.8);

  // ---- Rain: two layers at mid depths, hidden where the scene is nearer than the layer ----
  vec2 rainFar = base + k * (0.35 - uFocusDepth);
  vec2 rainNear = base + k * (0.6 - uFocusDepth);
  float rain = streaks(rainFar, 70.0, 1.6, 1.0) * 0.6 * (1.0 - smoothstep(0.3, 0.4, depth))
             + streaks(rainNear, 40.0, 2.2, 2.0) * (1.0 - smoothstep(0.55, 0.65, depth));
  color += vec3(0.75, 0.85, 1.0) * rain * uRain * 0.45;

  // ---- Leaves: three layers at different depths, each hidden where the scene is nearer ----
  // (the front layer passes in front of everything, so it's sparse)
  if (uLeaves > 0.0) {
    float light = (0.65 + 0.5 * luma) * ambient; // follow the scene's brightness
    vec4 leaf = leafLayer(base + k * (0.3 - uFocusDepth), 11.0, 1.0, 0.4, 3.0);
    color = mix(color, leaf.rgb * light, leaf.a * (1.0 - smoothstep(0.25, 0.35, depth)) * uLeaves * 0.8);
    leaf = leafLayer(base + k * (0.6 - uFocusDepth), 7.0, 0.9, 0.35, 5.0);
    color = mix(color, leaf.rgb * light, leaf.a * (1.0 - smoothstep(0.55, 0.65, depth)) * uLeaves);
    leaf = leafLayer(base + k * (0.95 - uFocusDepth), 4.0, 0.75, 0.15, 7.0);
    color = mix(color, leaf.rgb * light, leaf.a * uLeaves);
  }

  // ---- Cherry blossom petals: like the leaves, three depths hidden behind nearer objects ----
  if (uPetals > 0.0) {
    float light = (0.7 + 0.45 * luma) * ambient;
    vec4 petal = petalLayer(base + k * (0.3 - uFocusDepth), 15.0, 0.6, 0.35, 13.0);
    color = mix(color, petal.rgb * light, petal.a * (1.0 - smoothstep(0.25, 0.35, depth)) * uPetals * 0.8);
    petal = petalLayer(base + k * (0.6 - uFocusDepth), 9.0, 0.5, 0.3, 15.0);
    color = mix(color, petal.rgb * light, petal.a * (1.0 - smoothstep(0.55, 0.65, depth)) * uPetals);
    petal = petalLayer(base + k * (0.95 - uFocusDepth), 5.0, 0.4, 0.12, 17.0);
    color = mix(color, petal.rgb * light, petal.a * uPetals);
  }

  // ---- Winter: lanterns over the village, a chimney's smoke, a sleigh, the bell ----
  if (uSkyLanterns + uStarHeart + uVillageLights > 0.0) color = villageNight(color, uv, base, k, depth);
  if (uSleigh > 0.0) color = sleighRide(color, base + k * (uBurstDepth - uFocusDepth), depth);
  if (uSmoke > 0.0) color = chimneySmoke(color, base, k);
  if (uTimeStop > 0.0) {
    color = mix(color, vec3(dot(color, vec3(0.299, 0.587, 0.114))) * vec3(0.8, 0.95, 1.2), 0.14 * snowStill);
    color = bellWave(color, uv);
  }

  // ---- Snow: six depths up to uSnowFront ----
  if (uSnow > 0.0) {
    color = fallingSnow(color, uv, base, k, depth);
  }
  if (uBlizzard > 0.0) color = blizzard(color, uv, base, k, depth);

  // ---- Fireflies: two layers, hidden behind nearer objects and kept off the open sky
  // (they'd look like stars there), brighter where the scene is dark ----
  if (uFireflies > 0.0) {
    float ff = fireflyLayer(base + k * (0.4 - uFocusDepth), 7.0, 11.0) * 0.7 * (1.0 - smoothstep(0.35, 0.45, depth))
             + fireflyLayer(base + k * (0.75 - uFocusDepth), 4.0, 23.0) * (1.0 - smoothstep(0.7, 0.8, depth));
    ff *= smoothstep(0.02, 0.08, depth);
    color += vec3(1.0, 0.85, 0.35) * ff * (1.8 - luma) * uFireflies;
  }

  // ---- Stars: in the dark far sky only (depth ~0), so never on the land or near objects ----
  if (uStars > 0.0) {
    float sky = 1.0 - smoothstep(0.06, 0.15, depth);
    // Twinkle: pixels much brighter than the area around them (uBlur is that average) are stars,
    // if that area is dark: the rim of a moon is brighter than its surroundings too, but they're lit.
    float around = dot(texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float star = smoothstep(0.1, 0.35, luma - around) * (1.0 - smoothstep(0.2, 0.4, around)) * sky;
    // And only points: brighter than the pixels ~3 px away on all four sides. A neon strip or a
    // lit edge is as bright along its length, and twinkling it cell by cell cut it into blocks.
    const vec3 LUMA = vec3(0.299, 0.587, 0.114);
    vec2 px = vec2(0.003, 0.003 / TALL);
    float side = max(max(dot(texture2D(uImage, uv + vec2(px.x, 0.0)).rgb, LUMA), dot(texture2D(uImage, uv - vec2(px.x, 0.0)).rgb, LUMA)),
                     max(dot(texture2D(uImage, uv + vec2(0.0, px.y)).rgb, LUMA), dot(texture2D(uImage, uv - vec2(0.0, px.y)).rgb, LUMA)));
    star *= smoothstep(0.05, 0.15, luma - side);
    star *= 1.0 - gap * uHasBg; // a gap shows bg.webp, not the pixels measured here
    float starSeed = hash(floor(uv * 150.0));
    color *= 1.0 + star * sin(uTime * (1.5 + 3.0 * starSeed) + starSeed * 50.0) * 0.6 * uStars;

    // Shooting star: every PERIOD seconds, a streak crosses the upper sky in DURATION seconds,
    // at a random place and direction, on the farthest layer.
    const float PERIOD = 8.0;
    const float DURATION = 0.8;
    float slot = floor(uTime / PERIOD);
    float tIn = uTime - slot * PERIOD;
    if (tIn < DURATION) {
      float prog = tIn / DURATION;
      vec2 p = base + k * (0.0 - uFocusDepth);
      p.y *= TALL;
      vec2 dir = normalize(vec2(sign(hash(vec2(slot, 1.3)) - 0.5), -0.55));
      vec2 start = vec2(0.25 + 0.5 * hash(vec2(slot, 3.1)), (0.62 + 0.3 * hash(vec2(slot, 7.7))) * TALL) - dir * 0.15;
      vec2 rel = p - (start + dir * 0.55 * prog); // from the head
      float behind = -dot(rel, dir);
      float across = dot(rel, vec2(-dir.y, dir.x));
      float trail = 0.18 * min(prog * 3.0, 1.0);
      float streak = step(-0.003, behind) * (1.0 - smoothstep(0.0, trail, behind)) * exp(-across * across / 0.0000045);
      float head = exp(-dot(rel, rel) / 0.00002);
      color += vec3(0.85, 0.9, 1.0) * (streak + head) * sin(3.14159 * prog) * sky * uStars * 1.2;
    }
  }

  // ---- Sky traffic: flying cars behind the buildings ----
  if (uTraffic > 0.0) {
    color += skyTraffic(base, k, depth) * uTraffic;
  }

  // ---- Mist: over the city and its traffic; the drone flies in front of it ----
  if (uMist > 0.0) {
    color = rollingMist(color, uv, base + k * (MIST_DEPTH - uFocusDepth), depth, lit, uMistArea, uMist, vec3(0.2, 0.17, 0.3));
  }
  if (uHaze > 0.0) {
    color = rollingMist(color, uv, base + k * (uWipeDepth - uFocusDepth), depth, 1.0, uHazeArea, uHaze, vec3(0.2, 0.2, 0.19));
  }
  if (uDrone.w > 0.0) {
    color = drawDrone(color, base + k * (DRONE_DEPTH - uFocusDepth), depth);
  }

  // ---- Frost: on the glass, over everything outside the window ----
  if (uFrost > 0.0) {
    color = frostedGlass(color, uv, base + k * (FROST_DEPTH - uFocusDepth), depth);
  }

  // ---- Space: a black hole feeding, a spaceship's window ----
  if (uAccretion + uInfall + uJets > 0.0) {
    vec2 hole = (base + k * (HOLE_DEPTH - uFocusDepth) - uHoleArea.xy) * vec2(1.0, TALL);
    float open = burstOpen(depth);
    if (bursts * uJets > 0.0) color = mix(color, holeJets(color, hole, open), uJets);
    if (bursts * uInfall > 0.0) color = mix(color, infall(color, hole, open), uInfall);
    if (uAccretion > 0.0) color = accretion(color, uv, luma);
    float body = (1.0 - smoothstep(0.9, 1.3, length(toDisk(uv)))) * smoothstep(0.12, 0.5, luma);
    color += color * body * (0.7 * diskHeat * uInfall + 0.6 * surgeHold() * uJets) * open;
  }
  if (uCockpit > 0.0) color = cockpit(color, uv, depth, luma);
  if (bursts * uCityLights > 0.0) color = cityLights(color, uv, depth, luma);
  if (bursts * uWarp > 0.0) color = warpDrive(color, uv, base + k * (uBurstDepth - uFocusDepth), depth);

  // ---- Deep space: planets and a supernova, crystals and an aurora, rings and meteors ----
  if (uNightLights > 0.0) {
    float lamps = smoothstep(0.05, 0.25, color.r - color.b) * smoothstep(0.15, 0.45, luma) * (1.0 - step(1.0 - uHorizon, uv.y)) * smoothstep(0.3, 0.45, depth);
    color += color * lamps * (noise(vec2(uv.x, uv.y * TALL) * 70.0 + uTime * 1.3) - 0.4) * 1.3 * uNightLights;
  }
  if (bursts * uPlanetGlow > 0.0) color = mix(color, planetGlow(color, uv, base, k, depth, luma), uPlanetGlow);
  if (bursts * uSupernova > 0.0) color = mix(color, supernova(color, burstAt, burstOpen(depth)), uSupernova);
  if (uCrystalBreath + bursts * (uCrystalPulse + uAurora) > 0.0) color = crystals(color, uv, burstAt, base, k, depth, luma);
  if (uRingFlow + bursts * uRingPulse > 0.0) color = planetRings(color, uv, burstAt, depth, luma);
  if (bursts * uMeteors > 0.0) color = mix(color, meteors(color, uv, burstAt, depth, luma), uMeteors);

  // ---- Steamed-up glass, wiped clear by a finger ----
  if (uSteam > 0.0) {
    color = mix(steamedGlass(color, uv, base + k * (uWipeDepth - uFocusDepth), depth), color, clearGlass);
  }

  // ---- From a finger: petals, sparks, a wave through space, a trail of stardust ----
  if (bursts > 0.0) {
    float open = burstOpen(depth);
    if (uPetalBurst > 0.0) {
      vec4 petal = petalPuffs(burstAt);
      color = mix(color, petal.rgb * (0.75 + 0.35 * luma) * mix(1.0, ambient, 0.7), petal.a * open * uPetalBurst);
    }
    if (uSparks > 0.0) color += sparkBursts(burstAt) * open * uSparks;
    if (uGravity > 0.0) color += gravityLight(burstAt) * open * uGravity;
  }
  if (uTrail > 0.0) {
    color += dustTrail(uv, base + k * (uWipeDepth - uFocusDepth)) * uTrail;
  }

  // ---- Dust: two layers of out-of-focus specks just in front of everything, lit by the scene
  // around them. The front one is nearer than any surface, so it moves the most with the tilt. ----
  if (uDust > 0.0) {
    float specks = dustLayer(base + k * (1.15 - uFocusDepth), 4.0, 3.0)
                 + dustLayer(base + k * (0.9 - uFocusDepth), 8.0, 9.0) * 0.6 * (1.0 - smoothstep(0.85, 0.95, depth));
    vec3 around = texture2D(uBlur, clamp(uv, 0.0, 1.0)).rgb;
    color += (around * 0.8 + vec3(0.12, 0.1, 0.08)) * specks * uDust * 0.5 * ambient;
  }

  // ---- Blood moon: over everything that glows ----
  if (bursts * uBloodMoon > 0.0) color = bloodMoon(color, base - k * uFocusDepth, depth);

  // ---- Lens flare ----
  if (uFlare > 0.0) {
    color += lensFlare(base, k, center) * uFlare * sunUp;
  }

  // ---- Sheen: a diagonal band of light across near objects that slides with the tilt ----
  float near = smoothstep(0.45, 0.85, depth);
  float diagonal = dot(vUv - 0.5, vec2(0.86, 0.5));
  float band = exp(-pow((diagonal - uOffset.x * 0.6 - uOffset.y * 0.3) * 6.0, 2.0));
  color += vec3(0.8, 0.9, 1.0) * band * near * (0.3 + luma) * uSheen * 0.35;

  // ---- Stress test (preview only): red where the march stretches pixels ----
  // A step on screen that moves less than STRETCH_RATIO of a normal step through the image.
  if (uStress > 0.5) {
    const float D = 0.006;
    const float STRETCH_RATIO = 0.35;
    // Measured on the march without the gap fill (see marchUv). The CPU check steps down the
    // image; v runs bottom-up here.
    vec2 m = marchUv(base, k);
    float sx = (marchUv(base + vec2(D, 0.0), k).x - m.x) / D;
    float sy = (m.y - marchUv(base - vec2(0.0, D), k).y) / D;
    // With the background layer, the gaps show bg.webp instead of stretched pixels.
    float covered = step(0.5, gap * uHasBg);
    if ((sx < STRETCH_RATIO || sy < STRETCH_RATIO) && covered < 0.5) color = mix(color, vec3(1.0, 0.1, 0.1), 0.65);
  }

  gl_FragColor = vec4(color, 1.0);
}

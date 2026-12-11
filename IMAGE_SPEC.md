# Wallpaper image spec

How to make (or fix) an image so that **nothing important is ever cut off**, on any phone from
16:9 to 21:9, even while the wallpaper moves.

## Why images get cut

Phones have different shapes, from 16:9 to 21:9, and the wallpaper must fill the whole screen. So every
phone cuts off a different part of the edges. The 3D movement also needs a little spare image at
each edge. You can't stop the edges being cut, but you can make sure **only background is there**.

## The size

| | |
|---|---|
| Size | **1024 × 2048 px** (1:2, portrait) |
| Format | PNG, JPG or WebP. Put it in `/images` |
| Limit | at most 2048 px on each side (phone GPU limit) |

## The safe zone

```
  0                                 1024
  ┌───────────────────────────────────┐ 0
  │  background only (sky, city…)     │
  │    ┌─────────────────────────┐    │ 204
  │    │                         │    │
  │    │       SAFE ZONE         │    │
  │    │  x 146 – 878            │    │
  │    │  y 204 – 1844           │    │
  │    │                         │    │
  │    │  every person, vehicle, │    │
  │    │  face, drop, sign or    │    │
  │    │  object that matters    │    │
  │    │  goes in here           │    │
  │    │                         │    │
  │    └─────────────────────────┘    │ 1844
  │  background only (water, street…) │
  └───────────────────────────────────┘ 2048
     146                       878
```

- **Inside (x 146–878, y 204–1844):** about the middle 72% of the width and 80% of the height.
  Everything here is on screen on every phone, at any tilt.
- **Outside:** only background that can be cut anywhere without anyone noticing: sky, distant
  city, fog, water, road, wall texture. Nothing cut in half that the eye goes to.
- **Leave some air:** keep the subject a little inside the line, not touching it.
- **Lock screen:** the clock covers roughly the top quarter of the screen. Keep faces and the main subject below it.

These numbers are for the default settings (`movement 0.07`, `zoom 1.09`). More movement or zoom
makes the safe zone smaller. The preview always shows the real one.

How much each phone shows of a 1024 × 2048 image:

| Phone | Width shown | Height shown |
|---|---|---|
| 16:9 | 92% | 82% |
| 19.5:9 | 85% | 92% |
| 20:9 | 83% | 92% |
| 21:9 | 79% | 92% |

## Good for the 3D effect

- Clear layers: a **foreground** subject, a **middle**, a **far background**. The depth effect
  comes from the difference between them.
- The subject is clearly separated from what's behind it: an outline against sky or lights.
- Avoid, especially near the subject: glass, mirrors, reflections, thin wires and fences, and fog
  in front of the subject. They confuse the depth model.

## Prompt template (AI image tools)

> Vertical 1:2 phone wallpaper, 1024×2048. [scene]. The main subject is centred and takes up
> about the middle 60% of the frame, with plenty of open background on all four sides (sky,
> distant city, water), and no important objects near the edges. Clear foreground, midground
> and background layers, subject sharply separated from the background. No text, no watermark.

## Fixing the existing 9:16 images (outpainting)

The current 10 images are 941 × 1672 and fill the frame to the edges. With fit "smart" their subject
already stays on screen, but on tall phones some of them zoom out with blurred bands
(`npm run check:safe` names them). Outpainting removes the bands:

```bash
npm run prep:outpaint -- --only hovercar
```

1. Open `outpaint/<id>/guide.png` to see the placement: the image on a 1024 × 2048 canvas, with its
   subject (violet) inside the safe zone (green).
2. Give `outpaint/<id>/canvas.png` to an AI outpainting tool ("generative expand", "outpaint").
   The transparent area is what it should fill. Some tools want `mask.png` instead: white = fill.
3. Check the seams: no repeated objects, no half objects at the edges, same light and colours.
4. Save the result over `images/<id>.png` (1024 × 2048).
5. `npm run depth -- --only <id>`. The image's size changed, so the subject is detected again.

## Check

```bash
npm run check:safe                 # subject on screen on every phone? big blurred bands?
npm run dev                        # /preview → Framing
```

`check:safe` reports per pack whether the subject stays inside the safe zone and how far smart fit
zooms out on the worst phone. In the preview's crop map: green = safe zone, violet = subject box,
red = detected subject outside the safe zone. If the violet box misses something, use
*Draw subject* and drag a box around everything that must stay on screen.

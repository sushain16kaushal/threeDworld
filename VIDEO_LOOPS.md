# Video loops (`loop.mp4`)

A pack can have a short video of its own picture with things moving in it: hair and cloth in the
wind, water, rain, clouds, lights. It plays in place of the image, under the same depth parallax
and the same shader effects. The depth map, `bg.webp` and the smart-fit fill stay the still's.

This repo plays loops (web: `DepthViewer`'s `loopUrl`; Android: ANDROID_HANDOFF.md, *Video loop*);
it doesn't make them. Make them with an image-to-video AI tool from the pack's own `image.webp`.

## What can move, and what can't

The depth map belongs to the still. Anything that **stays where it is** can move: it keeps lining
up with its depth.

| Works | Doesn't work |
|---|---|
| Hair, a dress, a scarf, grass and leaves swaying | Walking, running, turning around |
| Water flowing, waves washing in, ripples, a waterfall | A person or animal moving across the picture |
| Rain, snow, petals, dust, sparks falling | Anything that moves more than a few % of the picture |
| Clouds, fog, nebulae drifting | Camera moves: pan, zoom, dolly, orbit |
| Lights flickering, neon pulsing, screens animating | Cuts, changes of lighting over the whole picture |
| Small far-away things moving (cars, people in the distance) | Big near objects moving (they'd come apart from their depth) |

So no walking. A figure that walks leaves its depth behind: at any tilt it smears and doubles,
because the parallax still moves the spot where it *was*.

## How to make one

1. **Start from `public/packs/<id>/image.webp`**, not the original PNG, so the first frame lines up
   pixel for pixel with the depth map.
2. In the image-to-video tool, use the image as the **start frame and also the end frame** (or the
   tool's "loop" option), so the video loops without a jump.
3. Prompt for a **still camera** and **gentle** motion (see the prompts below). Add to every prompt:
   *"Static camera, locked off, no zoom, no pan, no camera movement. Same framing as the image.
   Subtle, slow, seamless loop."*
4. Length about **5 s**. Same aspect as the image (9:16 for the current packs). No audio.
5. Export (or convert) to **H.264 MP4**, about 720 px wide, 2–4 Mbit/s, no audio track, "fast
   start" (moov atom first). Aim for under 3 MB.
6. Check the first frame against `image.webp`: same size and position, no crop, no colour shift.
7. Save it as `public/packs/<id>/loop.mp4`, run `npm run bg -- --only <id>` (or `npm run depth`)
   so `index.json` lists it (`"loop": true`), and look at it in `/preview` (Effects: *Video loop*).
8. Turn off the shader effects the video already does (table below): two rains on top of each
   other look wrong. Keep the ones that add depth (dust, petals, light, flare).
9. For the website: `npm run packs:upload -- --layers-only` (WEBSITE.md). For Android:
   `npm run android:export`.

Uploading the image to an AI tool sends it to that company: check its terms (who owns the output,
whether it trains on uploads) before using it for wallpapers you sell.

## Per wallpaper

Priority: **1** = the loop adds the most, **3** = little to add (the shader effects already cover it).

| Wallpaper | Priority | What moves (the prompt, plus the line from step 3) | Turn off when the loop is on |
|---|---|---|---|
| anime-sakura | 1 | Her long hair and white dress flow in a soft breeze, cherry blossom petals drift down, the grass sways, the clouds drift slowly. She stands still. | `wind` |
| anime-station | 1 | Rain falls steadily, water drips from the umbrella's edge, rain ripples in the puddles, the lamp glows and flickers softly, the train's windows glow. He stands still. | `flicker` |
| anime-island | 1 | The waterfall flows and splashes into the clouds, the clouds drift, the tree's leaves rustle, the swing sways a little, smoke rises from the chimney. The island stays still. | `fall`, `drift`, `wind` |
| water-shoreline | 1 | Glowing waves wash in over the rocks and draw back, the foam glows and fades, the stars twinkle. The rocks stay still. | `ripple` |
| anime-rooftop | 1 | His hair moves in the night breeze, the city lights twinkle, thin clouds drift past the moon. He sits still. | `wind` |
| water-wave | 1 | The wave curls slowly, its foam glows, the moon's reflection shimmers on the water. | `ripple`, `surf`, `sparkle` |
| space-nebula | 2 | The nebula's gas billows slowly, the planets turn slowly, the Earth's clouds move. | `drift` |
| nature-oak | 2 | The oak's leaves rustle, the grass waves, a few birds fly across the far sky, the sun's rays shimmer. | `wind` |
| water-raindrops | 2 | Raindrops slide down the glass and merge, the city lights behind blur and twinkle. | `glass` |
| cybercity-street | 2 | The lantern's flame flickers, neon signs pulse, reflections shimmer on the wet street, tiny far-away people walk slowly. | `flicker` |
| cybercity-skyline | 2 | Neon signs pulse, small flying cars cross far away, clouds drift past the moon. | `traffic`, `flicker` |
| cybercity-overlook | 2 | City lights twinkle, fog flows between the towers, clouds drift, the jacket's light strips pulse. He stands still. | `flicker` |
| cybercity-window | 2 | Rain runs down the window, city lights blink, small flying cars cross far away. | `glass`, `traffic` |
| space-blackhole | 2 | The glowing disk swirls around the black hole, the asteroid turns very slowly. | `spin` |
| space-window | 2 | The Earth turns slowly with its clouds, the console screens animate, the moon glows. | none |
| nature-fox | 2 | Leaves fall, the fur and tail stir in the wind, the fox's ears twitch. The fox stays seated. | `wind` |
| nature-stag | 2 | Sunbeams shimmer through the trees, dust motes float, the ferns sway. The stag stands still, breathing. | `wind` |
| nature-lotus | 2 | The butterfly's wings open and close slowly, the water ripples, the bokeh lights shimmer. | none |
| anime-shrine | 2 | The sunbeams shimmer, fireflies drift, the leaves rustle, mist moves slowly up the steps. | `wind` |
| space-crystals | 3 | The crystals glow and pulse, sparks float up, the clouds drift. | none |
| cybercity-hovercar | 3 | Neon pulses, far traffic moves, the car bobs very slightly. The car doesn't drive off. | `flicker` |
| water-droplet | 3 | The hanging drop swells and wobbles (it doesn't fall), the bokeh lights shimmer. | none |
| water-splash | 3 | Hard to loop (a splash happens once): only if the tool keeps the crown rippling in slow motion. | `ripple` |
| space-astronaut | 3 | The stars twinkle, dust drifts. Not much else should move. | none |
| nature-arch | 3 | The stars twinkle. The shader's `stars` already does this. | `stars` |

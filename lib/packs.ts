/** One wallpaper pack, as listed in public/packs/index.json (written by `npm run depth`). */
export type PackInfo = {
  id: string;
  title: string;
  width: number;
  height: number;
  /** Has a background layer, bg.webp (`npm run bg`). */
  bg?: boolean;
  /** Has a video loop, loop.mp4 (see VIDEO_LOOPS.md). */
  loop?: boolean;
};

/** Files in a pack. image.webp + depth.png + config.json is the contract with the Android app. */
export const packFiles = (id: string) => ({
  image: `/packs/${id}/image.webp`,
  depth: `/packs/${id}/depth.png`,
  config: `/packs/${id}/config.json`,
  thumb: `/packs/${id}/thumb.webp`, // preview UI only
  bg: `/packs/${id}/bg.webp`, // optional: only when PackInfo.bg
  loop: `/packs/${id}/loop.mp4`, // optional: only when PackInfo.loop
});

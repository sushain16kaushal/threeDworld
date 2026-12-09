/** One wallpaper pack, as listed in public/packs/index.json (written by `npm run depth`). */
export type PackInfo = {
  id: string;
  title: string;
  width: number;
  height: number;
};

/** Files in a pack. image.webp + depth.png + config.json is the contract with the Android app. */
export const packFiles = (id: string) => ({
  image: `/packs/${id}/image.webp`,
  depth: `/packs/${id}/depth.png`,
  config: `/packs/${id}/config.json`,
  thumb: `/packs/${id}/thumb.webp`, // preview UI only
});

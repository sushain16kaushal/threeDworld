-- Optional layers of a wallpaper (ImageKit URLs and file ids, like the image's):
--   bg    bg.webp, the background layer (`npm run bg`): a tilt's gaps next to near objects show
--         painted background instead of stretched pixels.
--   loop  loop.mp4, a video loop of the same picture that plays in place of the image
--         (VIDEO_LOOPS.md).
-- Run with: npm run db:migrate (safe to run again).

alter table public.wallpapers add column if not exists bg_url text;
alter table public.wallpapers add column if not exists bg_file_id text;
alter table public.wallpapers add column if not exists loop_url text;
alter table public.wallpapers add column if not exists loop_file_id text;

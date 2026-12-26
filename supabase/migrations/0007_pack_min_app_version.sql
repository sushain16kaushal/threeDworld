-- Lowest Android versionCode that can show a wallpaper (minAppVersionCode in GET /api/packs).
-- Null: every version can. Older apps that know the field hide the wallpaper.
-- Run with: npm run db:migrate (safe to run again).

alter table public.wallpapers add column if not exists min_app_version_code integer check (min_app_version_code > 0);

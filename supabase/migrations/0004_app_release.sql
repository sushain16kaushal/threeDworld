-- Verified app updates (GET /api/app-update and /api/sync-state):
--   apk_sha256      SHA-256 of the APK (64 lowercase hex). The app checks the download against it.
--   apk_not_before  apps offer the update from this time on (publish time + 5 minutes).
-- Run with: npm run db:migrate (safe to run again).

alter table public.site_settings add column if not exists apk_sha256 text check (apk_sha256 ~ '^[0-9a-f]{64}$');
alter table public.site_settings add column if not exists apk_not_before timestamptz;

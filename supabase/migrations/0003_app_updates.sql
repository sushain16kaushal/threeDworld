-- In-app update check of the Android app (GET /api/app-update):
--   apk_version_code   the APK's versionCode (app/build.gradle.kts). The app offers the update
--                      when this is higher than its own.
--   apk_release_notes  shown in the app's update dialog.
--   apk_force_update   the dialog has no "Later" button.
-- Run with: npm run db:migrate (safe to run again).

alter table public.site_settings add column if not exists apk_version_code integer check (apk_version_code > 0);
alter table public.site_settings add column if not exists apk_release_notes text;
alter table public.site_settings add column if not exists apk_force_update boolean not null default false;

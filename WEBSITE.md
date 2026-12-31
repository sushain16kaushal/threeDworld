# Auradepth website

The public site is one page (`/`): a live 3D preview of the wallpapers, the collection,
how it works and the APK download. No settings on it. Everything on it is managed from the
admin dashboard (`/admin`).

| Route | What it is | Who |
|---|---|---|
| `/` | Landing page. Hero phone = the "hero" wallpaper, gallery = every shown wallpaper | Everyone |
| `/custom` | Custom wallpapers: the pitch and the request form | Everyone |
| `/admin` | Dashboard: private wallpapers, custom requests, team links, feedback, poll, show/hide, order, hero, rename, delete, add wallpapers, APK link, password | Admin |
| `/admin/editor` | The tuning tool (same as `/preview`) on the website's wallpapers, with **Save to website** | Admin |
| `/preview` | The original tool on the local packs in `public/packs/` | Admin (or `PREVIEW_PUBLIC=1`) |

## Where things live

- **Images**: ImageKit, folder `/auradepth/packs/<id>/` (`image.webp`, `depth.png`, `thumb.webp`).
  The viewer loads them with `?tr=orig-true`: without it ImageKit re-encodes the depth map
  to a lossy WebP and the parallax breaks (`lib/site.ts`).
- **Data**: Supabase Postgres, tables `wallpapers`, `site_settings`, `admin_users`
  (`supabase/migrations/`). Only the Next.js server reads or writes them (`DATABASE_URL`);
  RLS is on with no policies, so Supabase's public API can't touch them.
- **Admin login**: email + password, the bcrypt hash is in `admin_users`. Logging in sets a
  7-day JWT in an httpOnly cookie. `proxy.ts` guards `/admin`, `/preview` and `/api/admin`,
  and every admin API checks the cookie again (`lib/server/auth.ts`).
- **Cache**: the landing page is prerendered and cached (`getPublicSiteData` in
  `lib/server/data.ts`, tag `site`). Every admin change expires the tag, so the page
  updates right away without a redeploy.

- **SEO**: title, description and structured data are in `lib/seo.ts`; `app/robots.ts` and
  `app/sitemap.ts` make `/robots.txt` and `/sitemap.xml` (updated by admin changes too). With a
  custom domain, set `NEXT_PUBLIC_SITE_URL` to it and redeploy, then submit
  `<domain>/sitemap.xml` in Google Search Console.

- **Android app API** (public, read-only; contract in section 11 of
  [ANDROID_HANDOFF.md](ANDROID_HANDOFF.md)): `/api/sync-state`, `/api/packs`, `/api/shader`, `/api/app-update`, and
  `POST /api/unlock` (section 12).
  An APK release goes live from **APK & site** only when it is complete (link, version name and code,
  SHA-256), hosted on the app's GitHub releases or this site, and downloadable. `npm test` covers it.
  "This site" is `NEXT_PUBLIC_SITE_URL`, else Vercel's production domain.

- **Shader updates to installed apps**: deploying a changed `public/shaders/parallax.frag` sends it to every app
  that supports `/api/shader`, so try it on a real phone first. For a new effect, add its key to `DEFAULT_CONFIG`
  (`lib/motion.ts`) and, if it animates or has an area, point or angle, to the lists in `lib/server/shader.ts`; `npm test`
  fails if a uniform is missing. **An effect that reacts to touch** also gets its key in `INTERACTIVE` (`lib/interact.ts`), in the list
  of the channel it reads: `uWipe` (drag), `uBursts` (tap) or `uTouch` (the finger itself). Apps from versionCode 13 then run it
  without an update. If the shader needs other new app code (another kind of touch, a texture), raise
  `SHADER_MIN_APP_VERSION_CODE` there.
- **Min app code** (dashboard > Wallpapers): apps with a lower version code hide that wallpaper. Leave it empty
  unless the wallpaper needs new app code. It needs `supabase/migrations/0007_pack_min_app_version.sql` (`npm run db:migrate`).

## Setup

```bash
cp .env.example .env              # fill it in
npm run db:migrate                # creates the tables (safe to run again)
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='...' npm run admin:user   # create / reset the admin
npm run packs:upload              # uploads public/packs/* to ImageKit and adds them (skips existing)
npm run dev
```

`npm run admin:user` also resets a forgotten password. The password comes from the
environment, never the command line, and only its hash is stored.

## Custom requests, feedback and the poll

Tables in `supabase/migrations/0005_engagement.sql`: run `npm run db:migrate` before deploying. Until
then the page works, but there is no poll and the forms answer with an error.
They are separate from the Android app's own `polls`, `poll_votes` and `wallpaper_feedback` in the same database;
the dashboard shows those too, read-only.

- **Custom requests** (`/custom`): saved first, then the visitor continues on WhatsApp. The WhatsApp
  number, the starting price and the choices are in `lib/engagement.ts`. **`FAST_DELIVERY`
  (`true`) promises delivery within 24 hours of payment**, which needs a released app that can receive
  a private wallpaper. `false` takes the promise off: the delivery date is then agreed with each price.
- **Referrals** (dashboard > **Team**): each member has a link, `/custom?ref=code`; `/?ref=code` works too. The browser
  remembers the last one opened for 30 days (`lib/referral.ts`, localStorage), and a request sent from it shows
  **Referred by**, which can also be set by hand. Paid = status paid, in progress or delivered. Needs
  `supabase/migrations/0008_referrals.sql` (`npm run db:migrate`); until then requests are saved without a referrer.
- **Offer**: `OFFER` in `lib/engagement.ts` (New Year: 50% off, 25 December 2026 to 15 January 2027, Indian time).
  It shows in the bar at the top of both pages, on `/custom`, in the home page's custom banner, the form's budgets and the WhatsApp message, and
  goes away by itself after the last day. Requests sent during it are marked in the dashboard.
- **Feedback**: one becomes a review on the landing page only if its sender allowed it and an admin
  ticks **On website** (the newest 6 show).
- **Poll**: one runs at a time, started in the dashboard. One vote per browser (a cookie), so it is a
  guide, not a fraud-proof count.
- Spam: a hidden field and an hourly limit per network, by a keyed hash of the IP (the IP isn't stored).
- Requests hold names and phone numbers: delete the ones you no longer need.

## Private wallpapers and unlock codes

A wallpaper for one customer: never on the website or in `/api/packs` (the database refuses to publish
one). The app gets it from `POST /api/unlock` with its code (section 12 of
[ANDROID_HANDOFF.md](ANDROID_HANDOFF.md)). Tables: `supabase/migrations/0006_private_wallpapers.sql`.

1. Put the image in `/private/images`, **not `/images`**: `/images` and `/public/packs` are in git, public
   on the website and copied into the Android export. `/private` is in none of them.
2. `npm run depth -- --private`, then `npm run bg -- --private`. The pack is in `/private/packs/<name>/`.
3. Dashboard > **Add wallpaper** > tick **Private**, choose the customer's request, and upload `image.webp`,
   `depth.png` and `bg.webp`.
4. **Private** tab: **Tune** it, try the code on your own phone, press **Reset phones**, then **Send on WhatsApp**.

A code works on 2 phones unless changed there. **Turn code off** stops new phones only: a phone that has the
wallpaper keeps it. **Delete** removes the files too. The files have unguessable addresses on ImageKit but no
login, so whoever has the address can open them. Delete the customer's photos from `/private` after delivery.

## New wallpapers

1. Put the image in `/images` and run `npm run depth` (makes `depth.png`).
2. Dashboard > **Add wallpaper**: title, category, the image and its `depth.png`. The browser
   uploads them straight to ImageKit and sets a safe movement, zoom and subject box from
   the depth map.
3. **Tune** it in the editor and press **Save to website**, then tick **Shown**.

(Or `npm run packs:upload -- <id>` for a pack already in `public/packs/`.)

**Changed a `config.json`?** Push it to `main`: [sync-configs.yml](.github/workflows/sync-configs.yml) runs the tests, waits until the
site is deployed and saves the change there, through the admin API. It sends only the values that changed since its last successful run, so
what was tuned in the dashboard stays. Where both changed the same value, the repo wins (the run shows a warning).

- **Setup, once:** GitHub > Settings > Secrets and variables > Actions > New repository secret: `JWT_SECRET`, the same as on Vercel.
  Change it in both places.
- **Failed?** Nothing is lost: fix the cause and press **Re-run jobs**, or push again. The next run sends what's still missing.
- **By hand:** Actions > Sync wallpaper configs > Run workflow. With wallpaper ids it sends their whole `config.json`, over the dashboard's.
- It doesn't add wallpapers or upload images: that's still `npm run packs:upload`.

**Background layer** (`bg.webp`, `npm run bg`): lets a wallpaper move further without streaks
next to near objects. The dashboard upload can't make one (it needs the local model), so:

```bash
npm run db:migrate                      # once: adds the bg_url and loop_url columns
npm run bg                              # paints bg.webp for the local packs
npm run packs:upload -- --layers-only   # adds it (and loop.mp4) to wallpapers already on the site, keeps their config
npm run packs:upload -- --force <id>    # or re-upload whole packs, config.json included
npm run packs:upload -- --config-only   # only push each pack's config.json (overwrites dashboard tuning)
```

Public pages load it resized and watermarked like the image.

**Video loop** (`loop.mp4`, see [VIDEO_LOOPS.md](VIDEO_LOOPS.md)): put it in the pack folder, run
`npm run depth` or `npm run bg` once so `index.json` lists it, then upload it the same way. Public
pages load it resized with a watermark (`previewLoopUrl` in `lib/site.ts`); ImageKit makes that copy
on the first request, and until it's ready the page shows the still. **Check once on the live site**
that the video plays and carries the watermark (ImageKit's video text layers are newer than its
image ones): if it doesn't play, the page just keeps the still.

## Deploying on Vercel

1. Import the repo. Framework: Next.js, nothing else to change.
2. Environment variables, from `.env.example`: `DATABASE_URL` (the **Transaction pooler**
   URL, port 6543), `JWT_SECRET`, `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT`,
   `NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, optionally `NEXT_PUBLIC_SITE_URL`.
3. Deploy. The build reads the database once to prerender the landing page.

## State of the live data (18 December 2026)

Already done on the live database and ImageKit:

- `npm run db:migrate`: the `bg_url`, `bg_file_id`, `loop_url` and `loop_file_id` columns exist.
- `npm run packs:upload -- --config-only`: every wallpaper's config is its `config.json` from
  this repo (stronger effects, `wind` and `petals`, `movement` up to 0.16). What had been saved
  in the dashboard before was overwritten.
- Later the same day, `movement` was capped at 0.12 in the repo (0.08 to 0.09 for packs with thin
  near objects), because at 0.16 the painted gaps looked smeared at full tilt. It was pushed with
  `npm run packs:upload -- --config-only` the same day, so the database has the capped values.
- `npm run packs:upload -- --layers-only`: all 25 wallpapers have their `bg.webp`.

Still to do:

- **Deploy the code that goes with it.** The database expects it now: a site still on the older
  code ignores `bg_url`, `wind` and `petals`, so the wallpapers above their old safe `movement` show streaks
  next to near objects at full tilt there. After deploying, save any small change in the
  dashboard so the landing page cache refreshes (or set `NEXT_PUBLIC_SITE_URL` in `.env`, and the
  upload scripts refresh the live site too, not only `localhost:3000`).
- **Video loops:** none yet. Make them as [VIDEO_LOOPS.md](VIDEO_LOOPS.md) says, then upload with
  `--layers-only` and check the watermark once on the live site.
- **Android:** `npm run android:export` and hand `android-dev/` over; what changed for the app is
  at the top of [ANDROID_HANDOFF.md](ANDROID_HANDOFF.md).

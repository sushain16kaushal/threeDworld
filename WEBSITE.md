# Auradepth website

The public site is one page (`/`): a live 3D preview of the wallpapers, the collection,
how it works and the APK download. No settings on it. Everything on it is managed from the
admin dashboard (`/admin`).

| Route | What it is | Who |
|---|---|---|
| `/` | Landing page. Hero phone = the "hero" wallpaper, gallery = every shown wallpaper | Everyone |
| `/admin` | Dashboard: show/hide, order, hero, rename, delete, add wallpapers, APK link, password | Admin |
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

## New wallpapers

1. Put the image in `/images` and run `npm run depth` (makes `depth.png`).
2. Dashboard > **Add wallpaper**: title, category, the image and its `depth.png`. The browser
   uploads them straight to ImageKit and sets a safe movement, zoom and subject box from
   the depth map.
3. **Tune** it in the editor and press **Save to website**, then tick **Shown**.

(Or `npm run packs:upload -- <id>` for a pack already in `public/packs/`.)

## Deploying on Vercel

1. Import the repo. Framework: Next.js, nothing else to change.
2. Environment variables, from `.env.example`: `DATABASE_URL` (the **Transaction pooler**
   URL, port 6543), `JWT_SECRET`, `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT`,
   `NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, optionally `NEXT_PUBLIC_SITE_URL`.
3. Deploy. The build reads the database once to prerender the landing page.

-- Auradepth website: wallpapers shown on the landing page, site settings, admin login.
-- Run with: npm run db:migrate
--
-- Every table here is read and written only by the Next.js server (DATABASE_URL).
-- RLS is on with no policies and anon/authenticated have no grants, so Supabase's public
-- REST API cannot read or change them, even with the publishable key.

create table if not exists public.wallpapers (
  id            text primary key check (id ~ '^[a-z0-9][a-z0-9-]*$'),
  title         text        not null,
  category      text        not null default 'other',
  width         integer     not null check (width > 0),
  height        integer     not null check (height > 0),
  -- ImageKit URLs and file ids (the ids are needed to delete the files).
  image_url     text        not null,
  depth_url     text        not null,
  thumb_url     text        not null,
  image_file_id text,
  depth_file_id text,
  thumb_file_id text,
  -- Same shape as the pack's config.json (lib/motion.ts WallpaperConfig).
  config        jsonb       not null,
  published     boolean     not null default false,
  featured      boolean     not null default false,
  sort_order    integer     not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists wallpapers_order_idx on public.wallpapers (sort_order, created_at);

-- Only one wallpaper can be the hero one.
create unique index if not exists wallpapers_one_featured on public.wallpapers (featured) where featured;

create table if not exists public.site_settings (
  id          integer primary key default 1 check (id = 1),
  apk_url     text,
  apk_version text,
  apk_size    text,
  updated_at  timestamptz not null default now()
);
insert into public.site_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.admin_users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email = lower(email)),
  password_hash text not null,
  created_at    timestamptz not null default now(),
  last_login_at timestamptz
);

alter table public.wallpapers    enable row level security;
alter table public.site_settings enable row level security;
alter table public.admin_users   enable row level security;

revoke all on table public.wallpapers, public.site_settings, public.admin_users from anon, authenticated;

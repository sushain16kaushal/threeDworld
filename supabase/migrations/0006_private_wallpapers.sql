-- Private wallpapers: made for one customer, delivered to the Android app with an unlock code
-- (POST /api/unlock).
-- Run with: npm run db:migrate (safe to run again).

-- A private wallpaper can't be published or made the hero one: the database refuses it, so no
-- mistake elsewhere can show a customer's wallpaper on the website or in the public app sync.
alter table public.wallpapers add column if not exists is_private boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'wallpapers_private_hidden'
                 and conrelid = 'public.wallpapers'::regclass) then
    alter table public.wallpapers add constraint wallpapers_private_hidden
      check (not (is_private and (published or featured)));
  end if;
end $$;

create table if not exists public.unlock_codes (
  code         text primary key check (code ~ '^AURA-[0-9A-Z]{4}-[0-9A-Z]{4}$'),
  wallpaper_id text        not null unique references public.wallpapers (id) on delete cascade,
  -- The custom request it was made for, if any.
  request_id   uuid        references public.custom_requests (id) on delete set null,
  max_devices  smallint    not null default 2 check (max_devices between 1 and 20),
  active       boolean     not null default true,
  created_at   timestamptz not null default now()
);

-- The phones that used a code (a hash of the app's device id).
create table if not exists public.unlock_devices (
  code        text        not null references public.unlock_codes (code) on delete cascade,
  device_hash text        not null,
  created_at  timestamptz not null default now(),
  primary key (code, device_hash)
);

-- Wrong codes, only to stop guessing. Rows older than a day are removed.
create table if not exists public.unlock_failures (
  id         bigint generated always as identity primary key,
  ip_hash    text        not null,
  created_at timestamptz not null default now()
);
create index if not exists unlock_failures_ip_idx on public.unlock_failures (ip_hash, created_at);

alter table public.unlock_codes    enable row level security;
alter table public.unlock_devices  enable row level security;
alter table public.unlock_failures enable row level security;

revoke all on table public.unlock_codes, public.unlock_devices, public.unlock_failures from anon, authenticated;

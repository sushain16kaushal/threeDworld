-- Visitor feedback, custom wallpaper requests and the category poll.
-- The site_ prefix matters: the Android app has its own polls, poll_votes and wallpaper_feedback
-- tables in this database (for logged-in app users). Those are not touched here.
-- Like the other tables: only the Next.js server reads and writes them.
--   ip_hash  keyed hash of the sender's IP, only for the hourly spam limit.
-- Run with: npm run db:migrate (safe to run again).

create table if not exists public.site_feedback (
  id          uuid primary key default gen_random_uuid(),
  rating      smallint    not null check (rating between 1 and 5),
  message     text        not null,
  name        text,
  phone_model text,
  -- The sender allowed showing it on the website; approved is the admin's choice.
  consent     boolean     not null default false,
  approved    boolean     not null default false check (consent or not approved),
  ip_hash     text        not null,
  created_at  timestamptz not null default now()
);
create index if not exists site_feedback_created_idx on public.site_feedback (created_at desc);

create table if not exists public.custom_requests (
  id          uuid primary key default gen_random_uuid(),
  name        text        not null,
  whatsapp    text        not null check (whatsapp ~ '^[0-9]{8,15}$'), -- with country code, no +
  phone_model text        not null,
  occasion    text        not null,
  style       text        not null,
  budget      text        not null,
  idea        text        not null,
  status      text        not null default 'new'
              check (status in ('new', 'quoted', 'paid', 'in_progress', 'delivered', 'cancelled')),
  note        text        not null default '', -- the admin's own, never shown to the customer
  ip_hash     text        not null,
  created_at  timestamptz not null default now()
);
create index if not exists custom_requests_created_idx on public.custom_requests (created_at desc);

create table if not exists public.site_polls (
  id         uuid primary key default gen_random_uuid(),
  question   text        not null,
  options    jsonb       not null, -- array of labels; a vote stores the index
  active     boolean     not null default false,
  created_at timestamptz not null default now()
);
-- Only one poll runs at a time.
create unique index if not exists site_polls_one_active on public.site_polls (active) where active;

create table if not exists public.site_poll_votes (
  poll_id    uuid        not null references public.site_polls (id) on delete cascade,
  voter_id   uuid        not null, -- random id from the voter's cookie
  choice     smallint    not null check (choice >= 0),
  ip_hash    text        not null,
  created_at timestamptz not null default now(),
  primary key (poll_id, voter_id)
);

alter table public.site_feedback        enable row level security;
alter table public.custom_requests enable row level security;
alter table public.site_polls           enable row level security;
alter table public.site_poll_votes      enable row level security;

revoke all on table public.site_feedback, public.custom_requests, public.site_polls, public.site_poll_votes from anon, authenticated;

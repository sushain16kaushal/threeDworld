-- Team members with their own link (/custom?ref=code), and who referred each custom request.
-- Run with: npm run db:migrate (safe to run again).

create table if not exists public.team_members (
  id         uuid primary key default gen_random_uuid(),
  name       text        not null,
  code       text        not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  active     boolean     not null default true, -- false: the link still opens, but no longer counts
  created_at timestamptz not null default now()
);

alter table public.team_members enable row level security;
revoke all on table public.team_members from anon, authenticated;

-- Null: nobody ("Direct"). A member with requests can't be deleted, only paused.
alter table public.custom_requests add column if not exists referrer_id uuid references public.team_members (id);
create index if not exists custom_requests_referrer_idx on public.custom_requests (referrer_id);

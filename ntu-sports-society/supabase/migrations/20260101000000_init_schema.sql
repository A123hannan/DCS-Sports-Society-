-- NTU Sports Society: Initial Database Schema and Row Level Security (RLS) Policies
-- Migration: 20260101000000_init_schema.sql

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- 1. Classes Table
create table if not exists public.classes (
  id text primary key,
  program text not null check (program in ('BSCS', 'SE', 'AI', 'CET')),
  semester smallint not null check (semester in (1, 3, 5, 7)),
  section text not null,
  created_at timestamptz not null default now()
);

-- 2. Teams Table (e.g. bscs-3b-m)
create table if not exists public.teams (
  id text primary key,
  class_id text not null references public.classes(id) on delete cascade,
  gender text not null check (gender in ('male', 'female')),
  name text not null,
  created_at timestamptz not null default now()
);

-- 3. Sports Table
create table if not exists public.sports (
  id text primary key,
  name text not null,
  minutes integer not null check (minutes > 0),
  buffer integer not null check (buffer >= 0),
  venues jsonb not null default '{}'::jsonb,
  start_day jsonb not null default '[1,2,3,4,5]'::jsonb,
  created_at timestamptz not null default now()
);

-- 4. Venues Table
create table if not exists public.venues (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

-- 5. Matches Table
create table if not exists public.matches (
  id text primary key,
  sport_id text not null references public.sports(id) on delete cascade,
  gender text not null check (gender in ('male', 'female')),
  round smallint not null,
  rounds smallint not null,
  round_name text not null,
  index smallint not null,
  feeders jsonb not null,
  home text references public.teams(id) on delete set null,
  away text references public.teams(id) on delete set null,
  venue_id text,
  day smallint not null,
  start integer not null, -- minutes from midnight
  "end" integer not null,   -- minutes from midnight
  status text not null check (status in ('scheduled', 'live', 'finished', 'postponed')) default 'scheduled',
  score jsonb,
  winner text references public.teams(id) on delete set null,
  planned jsonb,
  provisional boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Squads Table
create table if not exists public.squads (
  team_id text not null references public.teams(id) on delete cascade,
  sport_id text not null references public.sports(id) on delete cascade,
  captain text not null,
  vice_captain text,
  manager text,
  players jsonb not null default '[]'::jsonb,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (team_id, sport_id)
);

-- 7. Tournament Settings Table
create table if not exists public.tournament_settings (
  id text primary key default 'default',
  day_start integer not null default 600,
  day_end integer not null default 980,
  days smallint not null default 5,
  reserve_days smallint not null default 1,
  min_rest integer not null default 60,
  cross_rest integer not null default 60,
  blackouts jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- 8. Placement & Dynamic Scheduling Audit Log
create table if not exists public.placement_logs (
  id text primary key,
  match_id text not null references public.matches(id) on delete cascade,
  sport_id text not null,
  gender text not null,
  round_name text not null,
  teams text not null,
  from_day smallint not null,
  from_start integer not null,
  to_day smallint not null,
  to_start integer not null,
  venue_id text not null,
  reason text not null,
  timestamp timestamptz not null default now()
);

-- 9. Champions Table
create table if not exists public.champions (
  id uuid primary key default uuid_generate_v4(),
  year smallint not null,
  sport_id text not null references public.sports(id) on delete cascade,
  gender text not null check (gender in ('male', 'female')),
  champion_class_id text not null references public.classes(id) on delete cascade,
  runner_up_class_id text references public.classes(id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

--------------------------------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) POLICIES
--------------------------------------------------------------------------------

alter table public.classes enable row level security;
alter table public.teams enable row level security;
alter table public.sports enable row level security;
alter table public.venues enable row level security;
alter table public.matches enable row level security;
alter table public.squads enable row level security;
alter table public.tournament_settings enable row level security;
alter table public.placement_logs enable row level security;
alter table public.champions enable row level security;

-- Public read access: Anyone (visitor, student, player) can view tournament data
create policy "Public can read classes" on public.classes for select using (true);
create policy "Public can read teams" on public.teams for select using (true);
create policy "Public can read sports" on public.sports for select using (true);
create policy "Public can read venues" on public.venues for select using (true);
create policy "Public can read matches" on public.matches for select using (true);
create policy "Public can read squads" on public.squads for select using (true);
create policy "Public can read settings" on public.tournament_settings for select using (true);
create policy "Public can read placement logs" on public.placement_logs for select using (true);
create policy "Public can read champions" on public.champions for select using (true);

-- Admin role full write permissions:
create policy "Admins have full access to matches" on public.matches
  for all using (auth.jwt() ->> 'role' = 'admin' or (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin');

create policy "Admins have full access to squads" on public.squads
  for all using (auth.jwt() ->> 'role' = 'admin' or (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin');

create policy "Admins have full access to settings" on public.tournament_settings
  for all using (auth.jwt() ->> 'role' = 'admin' or (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin');

create policy "Admins can manage placement logs" on public.placement_logs
  for all using (auth.jwt() ->> 'role' = 'admin' or (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin');

-- Scorer role: Can update match status, scores, and winner
create policy "Scorers can update match scores" on public.matches
  for update using (
    auth.jwt() ->> 'role' in ('scorer', 'admin') or 
    (auth.jwt() -> 'user_metadata' ->> 'role') in ('scorer', 'admin')
  );

-- Team Rep role: Can manage squad roster for their specific team
create policy "Team reps can update their team squads" on public.squads
  for update using (
    auth.jwt() ->> 'role' = 'admin' or
    (auth.jwt() -> 'user_metadata' ->> 'team_id') = team_id
  );

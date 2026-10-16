-- NTU DCS Sports Society — Initial Schema
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor → New query)

-- ─── Classes ───────────────────────────────────────────────────────────────
create table if not exists classes (
  id          text primary key,
  name        text not null,
  short_name  text,
  created_at  timestamptz default now()
);

-- ─── Teams ─────────────────────────────────────────────────────────────────
create table if not exists teams (
  id          text primary key,
  name        text not null,
  class_id    text references classes(id) on delete cascade,
  logo_url    text,
  created_at  timestamptz default now()
);

-- ─── Sports ────────────────────────────────────────────────────────────────
create table if not exists sports (
  id          text primary key,
  name        text not null,
  color       text,
  icon        text,
  created_at  timestamptz default now()
);

-- ─── Venues ────────────────────────────────────────────────────────────────
create table if not exists venues (
  id          text primary key,
  name        text not null,
  location    text,
  created_at  timestamptz default now()
);

-- ─── Settings ──────────────────────────────────────────────────────────────
create table if not exists settings (
  id                  integer primary key default 1,
  tournament_name     text default 'NTU DCS Sports Gala',
  current_day         integer default 1,
  total_days          integer default 5,
  start_date          date,
  lock_schedule       boolean default false,
  updated_at          timestamptz default now(),
  constraint settings_single_row check (id = 1)
);
insert into settings (id) values (1) on conflict do nothing;

-- ─── Matches ───────────────────────────────────────────────────────────────
create table if not exists matches (
  id              text primary key,
  sport_id        text references sports(id),
  home_team_id    text references teams(id),
  away_team_id    text references teams(id),
  venue_id        text references venues(id),
  day             integer not null,
  start_time      integer not null,  -- minutes from midnight
  duration        integer default 60,
  status          text default 'scheduled' check (status in ('scheduled','live','completed','cancelled')),
  winner_id       text references teams(id),
  home_score      integer,
  away_score      integer,
  score_note      text,
  round           text,
  group_name      text,
  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);

-- ─── Squads ────────────────────────────────────────────────────────────────
create table if not exists squads (
  id          uuid primary key default gen_random_uuid(),
  team_id     text references teams(id) on delete cascade,
  sport_id    text references sports(id) on delete cascade,
  players     jsonb default '[]',
  updated_at  timestamptz default now(),
  unique (team_id, sport_id)
);

-- ─── Placement Log ─────────────────────────────────────────────────────────
create table if not exists placement_logs (
  id              uuid primary key default gen_random_uuid(),
  match_id        text references matches(id),
  winner_id       text references teams(id),
  next_match_id   text references matches(id),
  slot            text,
  created_at      timestamptz default now()
);

-- ─── Row Level Security ────────────────────────────────────────────────────
-- Public read for everything
alter table classes    enable row level security;
alter table teams      enable row level security;
alter table sports     enable row level security;
alter table venues     enable row level security;
alter table settings   enable row level security;
alter table matches    enable row level security;
alter table squads     enable row level security;
alter table placement_logs enable row level security;

-- Anyone can read
create policy "public read classes"    on classes    for select using (true);
create policy "public read teams"      on teams      for select using (true);
create policy "public read sports"     on sports     for select using (true);
create policy "public read venues"     on venues     for select using (true);
create policy "public read settings"   on settings   for select using (true);
create policy "public read matches"    on matches    for select using (true);
create policy "public read squads"     on squads     for select using (true);
create policy "public read logs"       on placement_logs for select using (true);

-- Only admin users can write
create policy "admin write classes"    on classes    for all using ((auth.jwt()->'user_metadata'->>'role') = 'admin');
create policy "admin write teams"      on teams      for all using ((auth.jwt()->'user_metadata'->>'role') = 'admin');
create policy "admin write sports"     on sports     for all using ((auth.jwt()->'user_metadata'->>'role') = 'admin');
create policy "admin write venues"     on venues     for all using ((auth.jwt()->'user_metadata'->>'role') = 'admin');
create policy "admin write settings"   on settings   for all using ((auth.jwt()->'user_metadata'->>'role') = 'admin');
create policy "admin write matches"    on matches    for all using ((auth.jwt()->'user_metadata'->>'role') = 'admin');
create policy "scorer write matches"   on matches    for update using (
  (auth.jwt()->'user_metadata'->>'role') in ('admin', 'scorer')
);
create policy "admin write logs"       on placement_logs for all using ((auth.jwt()->'user_metadata'->>'role') = 'admin');
create policy "squad write"            on squads for all using (
  (auth.jwt()->'user_metadata'->>'role') in ('admin', 'team_rep')
);

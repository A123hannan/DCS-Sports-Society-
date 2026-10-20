-- NTU DCS Sports Society — Portal Content, Tournaments, Schedules & Match Store
-- Run this in Supabase Dashboard → SQL Editor → New Query

-- 1. Portal Content (Tournaments config, rules, announcements, committee, gallery, champions)
create table if not exists portal_content (
  id text primary key default 'active',
  data jsonb not null,
  updated_at timestamptz default now()
);

alter table portal_content enable row level security;

create policy "public_read_portal_content"
  on portal_content for select
  to anon, authenticated
  using (true);

create policy "public_insert_portal_content"
  on portal_content for insert
  to anon, authenticated
  with check (true);

create policy "public_update_portal_content"
  on portal_content for update
  to anon, authenticated
  using (true)
  with check (true);

-- 2. Tournaments Store (Tournament editions, drafts, and sport configurations)
create table if not exists tournaments_store (
  id text primary key default 'all',
  data jsonb not null,
  updated_at timestamptz default now()
);

alter table tournaments_store enable row level security;

create policy "public_read_tournaments_store"
  on tournaments_store for select
  to anon, authenticated
  using (true);

create policy "public_insert_tournaments_store"
  on tournaments_store for insert
  to anon, authenticated
  with check (true);

create policy "public_update_tournaments_store"
  on tournaments_store for update
  to anon, authenticated
  using (true)
  with check (true);

-- 3. Schedule Store (Generated schedule matches and fingerprint)
create table if not exists schedule_store (
  id text primary key default 'active',
  data jsonb not null,
  fingerprint text,
  updated_at timestamptz default now()
);

alter table schedule_store enable row level security;

create policy "public_read_schedule_store"
  on schedule_store for select
  to anon, authenticated
  using (true);

create policy "public_insert_schedule_store"
  on schedule_store for insert
  to anon, authenticated
  with check (true);

create policy "public_update_schedule_store"
  on schedule_store for update
  to anon, authenticated
  using (true)
  with check (true);

-- 4. Live Match Store (Scores, match progress, audit logs)
create table if not exists matches_store (
  id text primary key default 'active',
  data jsonb not null,
  updated_at timestamptz default now()
);

alter table matches_store enable row level security;

create policy "public_read_matches_store"
  on matches_store for select
  to anon, authenticated
  using (true);

create policy "public_insert_matches_store"
  on matches_store for insert
  to anon, authenticated
  with check (true);

create policy "public_update_matches_store"
  on matches_store for update
  to anon, authenticated
  using (true)
  with check (true);

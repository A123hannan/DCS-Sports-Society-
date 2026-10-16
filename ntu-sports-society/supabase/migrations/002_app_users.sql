-- NTU DCS Sports Society — App Users Table
-- Run this in Supabase Dashboard → SQL Editor → New Query

-- ─── App Users (custom auth — no email confirmation needed) ─────────────────
create table if not exists app_users (
  id             bigserial primary key,
  email          text not null unique,
  password_plain text not null,        -- demo only; use hashed passwords in production
  role           text not null default 'visitor'
                   check (role in ('visitor','team_rep','scorer','admin')),
  name           text,
  created_at     timestamptz default now()
);

-- Row Level Security — public read for auth checks via anon key
alter table app_users enable row level security;

-- Allow the anon key to SELECT (needed for login check)
create policy "anon can read app_users for auth"
  on app_users for select
  to anon
  using (true);

-- Allow anon to INSERT new rows (needed for signup)
create policy "anon can insert app_users"
  on app_users for insert
  to anon
  with check (true);

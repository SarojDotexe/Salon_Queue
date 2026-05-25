-- ─────────────────────────────────────────────────────────────────────────────
-- Salon Queue — Supabase SQL Schema
-- Run this in: Supabase Dashboard → SQL Editor → New Query
-- ─────────────────────────────────────────────────────────────────────────────

-- Enable UUID generation (already on in Supabase, just in case)
create extension if not exists "pgcrypto";


-- ── salons ────────────────────────────────────────────────────────────────────
-- One row per salon. You'll expand this with owner_id (FK → auth.users) later.

create table if not exists salons (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now()
);

-- Insert a placeholder salon so foreign keys work before auth is wired up.
-- Replace the uuid below with your own if you want a fixed SALON_ID.
insert into salons (id, name)
values ('00000000-0000-0000-0000-000000000000', 'Glamour Studio')
on conflict (id) do nothing;


-- ── customers ─────────────────────────────────────────────────────────────────
-- One row per person. Intentionally minimal — no auth link yet.

create table if not exists customers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  phone      text,                     -- nullable, collected optionally
  created_at timestamptz not null default now()
);


-- ── queue_entries ─────────────────────────────────────────────────────────────
-- One row per visit / queue slot.

create table if not exists queue_entries (
  id           uuid primary key default gen_random_uuid(),
  salon_id     uuid not null references salons(id)    on delete cascade,
  customer_id  uuid not null references customers(id) on delete cascade,
  service      text not null,
  status       text not null default 'waiting'
                 check (status in ('waiting', 'serving', 'completed', 'cancelled')),
  position     integer not null,
  joined_at    timestamptz not null default now(),
  started_at   timestamptz,           -- set when status → serving
  completed_at timestamptz            -- set when status → completed
);

-- Fast lookups: fetch queue for a salon ordered by position
create index if not exists idx_queue_entries_salon_position
  on queue_entries (salon_id, position asc);

-- Fast lookups: filter by status
create index if not exists idx_queue_entries_status
  on queue_entries (status);


-- ── Row Level Security ────────────────────────────────────────────────────────
-- Policies are OPEN for now (no auth). Tighten these when you add auth.

alter table salons        enable row level security;
alter table customers     enable row level security;
alter table queue_entries enable row level security;

-- Allow all operations from the browser (anon key) until auth is ready
create policy "public read salons"         on salons        for select using (true);
create policy "public read customers"      on customers     for select using (true);
create policy "public insert customers"    on customers     for insert with check (true);
create policy "public read queue_entries"  on queue_entries for select using (true);
create policy "public insert queue_entries" on queue_entries for insert with check (true);
create policy "public update queue_entries" on queue_entries for update using (true);


-- ── Realtime ─────────────────────────────────────────────────────────────────
-- Enable Supabase Realtime on queue_entries so the dashboard auto-updates.
-- Do this in: Supabase Dashboard → Database → Replication → queue_entries → toggle ON
-- Or run:
alter publication supabase_realtime add table queue_entries;
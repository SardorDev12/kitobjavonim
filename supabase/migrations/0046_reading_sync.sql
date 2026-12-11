-- =============================================================================
-- 0046_reading_sync.sql
--
-- Keeps the reading timer in step between a person's phone and the web: the
-- running 30-minute session, the minutes read (day by day and per book) and the
-- daily goal now live in the database, and every device the person is signed in
-- on follows it, within a moment (Realtime). Until now all three were kept on
-- each device alone, so a timer started on the phone was invisible on the web.
--
--   reading_sessions  one row per timed session: running ('active'), finished
--                     ('done', with the minutes and the local day it counts for)
--                     or abandoned ('cancelled'). Only one session can be active
--                     per person at a time.
--   reading_prefs     the daily reading goal in minutes.
--
-- Rows are the person's own (row level security); the app writes them directly.
-- Nothing here records which page was read or anything about other people.
-- =============================================================================

create table reading_sessions (
  id            uuid primary key,                  -- made by the app, so a retry never duplicates
  user_id       uuid not null references profiles (id) on delete cascade,
  entry_id      uuid,                              -- the library copy being read (not a foreign key: the copy may be deleted later)
  started_at    timestamptz not null,
  duration_sec  int not null check (duration_sec between 1 and 14400),
  paused_at     timestamptz,
  paused_ms     bigint not null default 0 check (paused_ms >= 0),
  co_session_id uuid,
  status        text not null default 'active' check (status in ('active', 'done', 'cancelled')),
  minutes       int check (minutes is null or minutes between 0 and 240),
  day           date,                              -- the local calendar day a finished session counts for; null for older totals not tied to a day
  updated_at    timestamptz not null default now()
);

-- One running session per person: starting a second on another device is refused
-- and that device then adopts the first.
create unique index reading_sessions_one_active on reading_sessions (user_id) where status = 'active';
create index reading_sessions_done_idx on reading_sessions (user_id, day) where status = 'done';

alter table reading_sessions enable row level security;

create policy "own reading sessions: select" on reading_sessions
  for select to authenticated using (user_id = auth.uid());
create policy "own reading sessions: insert" on reading_sessions
  for insert to authenticated with check (user_id = auth.uid());
create policy "own reading sessions: update" on reading_sessions
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own reading sessions: delete" on reading_sessions
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on reading_sessions to authenticated;

create or replace function public.reading_sessions_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger reading_sessions_touch
  before update on reading_sessions
  for each row execute function public.reading_sessions_touch();

create table reading_prefs (
  user_id     uuid primary key references profiles (id) on delete cascade,
  daily_goal  int not null default 30 check (daily_goal between 5 and 600),
  updated_at  timestamptz not null default now()
);

alter table reading_prefs enable row level security;

create policy "own reading prefs: select" on reading_prefs
  for select to authenticated using (user_id = auth.uid());
create policy "own reading prefs: insert" on reading_prefs
  for insert to authenticated with check (user_id = auth.uid());
create policy "own reading prefs: update" on reading_prefs
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update on reading_prefs to authenticated;

-- Send session changes over Realtime so another device updates at once (skipped
-- when the table is already in the publication, so this can be run again).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reading_sessions'
     ) then
    alter publication supabase_realtime add table public.reading_sessions;
  end if;
end;
$$;

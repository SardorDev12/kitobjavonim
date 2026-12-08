-- =============================================================================
-- 0045_partner_realtime.sql
--
-- Live updates for Kitobxonlar: when a friend comes online or goes offline,
-- starts or stops reading, sends a request or an invitation, or joins a shared
-- session, the other phones hear about it within a moment instead of at the next
-- refresh. Builds on 0042-0044.
--
-- Supabase Realtime only delivers a row change to someone who could SELECT that
-- row, so this opens narrow read access, each rule matching what the person can
-- already see through the functions:
--   reader_presence     rows of people who let me see their status (and my own)
--   co_session_members  my own rows, and the rows of sessions I have joined
--   friendships         already readable (own rows, see 0042)
-- Row changes only make the app re-ask the lists; the lists themselves still
-- come from the functions, which apply the privacy rules.
--
-- Also adds partner_go_offline(): the app calls it when it goes to the
-- background, so friends see "offline" at once rather than after the 90 second
-- timeout.
-- =============================================================================

-- Policy helpers: they take only the row's own id and use auth.uid() for the
-- viewer, so they cannot be used to probe other people's relationships.
create or replace function public.partner_visible_to_me(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_owner = auth.uid() or public.partner_can_see(p_owner, auth.uid());
$$;

create or replace function public.co_i_joined(p_session uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from co_session_members m
    where m.session_id = p_session and m.user_id = auth.uid() and m.status = 'joined'
  );
$$;

revoke all on function public.partner_visible_to_me(uuid), public.co_i_joined(uuid) from public, anon;
grant execute on function public.partner_visible_to_me(uuid), public.co_i_joined(uuid) to authenticated;

drop policy if exists "see presence I am allowed to see" on reader_presence;
create policy "see presence I am allowed to see" on reader_presence
  for select to authenticated using (public.partner_visible_to_me(user_id));
grant select on reader_presence to authenticated;

drop policy if exists "see my own and my sessions' members" on co_session_members;
create policy "see my own and my sessions' members" on co_session_members
  for select to authenticated using (user_id = auth.uid() or public.co_i_joined(session_id));
grant select on co_session_members to authenticated;

-- Going to the background: show as offline now, and not reading.
create or replace function public.partner_go_offline()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  update reader_presence
  set last_seen = now() - interval '5 minutes',
      reading_started_at = null,
      reading_until = null,
      co_session_id = null
  where user_id = auth.uid();
end;
$$;

revoke all on function public.partner_go_offline() from public, anon;
grant execute on function public.partner_go_offline() to authenticated;

-- Send these tables' changes over Realtime (skipped for a table that is already
-- in the publication, so this can be run again safely).
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['reader_presence', 'friendships', 'co_session_members'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end;
$$;

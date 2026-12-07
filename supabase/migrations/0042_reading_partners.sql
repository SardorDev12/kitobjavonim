-- =============================================================================
-- 0042_reading_partners.sql
--
-- "Kitobxonlar" (readers): friends, who is online, who is reading right now,
-- and reading a 30-minute session together.
--
--   partner_settings   who may see my online / reading status, and whether I
--                      accept friend requests and reading invites
--   friendships        requests and accepted friendships (one row per pair)
--   reader_presence    "I am in the app" (last_seen) and, while a timer runs,
--                      when it started and ends
--   co_sessions        a timed session that several people read together
--   co_session_members who is invited to / has joined a session
--
-- Every table except partner_settings (own row only) and friendships (own rows,
-- read-only) is closed to direct access: the app talks to them only through the
-- functions below, which are security definer and always check auth.uid(). That
-- is what keeps "who is online" private: a person's presence is only ever
-- returned to someone allowed to see it (see partner_can_see).
--
-- Nothing here shows or stores which book anyone is reading.
--
-- Online = seen in the last 90 seconds (the app sends a heartbeat every ~45 s
-- while it is open and in front). Reading = online and reading_until is in the
-- future.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Settings
-- -----------------------------------------------------------------------------

create table partner_settings (
  user_id         uuid primary key references profiles (id) on delete cascade,
  -- Who sees that I am online / reading: everyone, my friends only, or nobody.
  share_status    text not null default 'friends' check (share_status in ('everyone', 'friends', 'nobody')),
  accept_requests boolean not null default true,
  accept_invites  boolean not null default true,
  updated_at      timestamptz not null default now()
);

alter table partner_settings enable row level security;

create policy "own partner settings: select" on partner_settings
  for select to authenticated using (user_id = auth.uid());
create policy "own partner settings: insert" on partner_settings
  for insert to authenticated with check (user_id = auth.uid());
create policy "own partner settings: update" on partner_settings
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update on partner_settings to authenticated;

-- -----------------------------------------------------------------------------
-- Friendships
-- -----------------------------------------------------------------------------

create table friendships (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null references profiles (id) on delete cascade,
  addressee_id  uuid not null references profiles (id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  constraint friendships_not_self check (requester_id <> addressee_id)
);

-- One row per pair, whichever way round the request went.
create unique index friendships_pair_uniq
  on friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on friendships (addressee_id, status);
create index friendships_requester_idx on friendships (requester_id, status);

alter table friendships enable row level security;

create policy "see own friendships" on friendships
  for select to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());

-- Read-only for the app; requests, answers and removals go through functions.
grant select on friendships to authenticated;

-- -----------------------------------------------------------------------------
-- Presence
-- -----------------------------------------------------------------------------

create table reader_presence (
  user_id            uuid primary key references profiles (id) on delete cascade,
  last_seen          timestamptz not null default now(),
  reading_started_at timestamptz,
  reading_until      timestamptz,
  co_session_id      uuid
);

alter table reader_presence enable row level security;
-- No policies and no grants: only the functions below touch this table.

-- -----------------------------------------------------------------------------
-- Reading together
-- -----------------------------------------------------------------------------

create table co_sessions (
  id           uuid primary key default gen_random_uuid(),
  host_id      uuid not null references profiles (id) on delete cascade,
  started_at   timestamptz not null,
  duration_sec int not null default 1800 check (duration_sec between 60 and 14400),
  created_at   timestamptz not null default now()
);

create table co_session_members (
  session_id uuid not null references co_sessions (id) on delete cascade,
  user_id    uuid not null references profiles (id) on delete cascade,
  status     text not null default 'invited' check (status in ('invited', 'joined', 'declined')),
  invited_by uuid references profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

create index co_session_members_user_idx on co_session_members (user_id, status);

alter table co_sessions enable row level security;
alter table co_session_members enable row level security;
-- No policies and no grants: only the functions below touch these tables.

alter table reader_presence
  add constraint reader_presence_co_session_fk
  foreign key (co_session_id) references co_sessions (id) on delete set null;

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

create or replace function public.partner_are_friends(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from friendships f
    where f.status = 'accepted'
      and ((f.requester_id = p_a and f.addressee_id = p_b)
        or (f.requester_id = p_b and f.addressee_id = p_a))
  );
$$;

-- May p_viewer see whether p_owner is online / reading? Follows p_owner's
-- choice; with no settings row yet the default is "friends".
create or replace function public.partner_can_see(p_owner uuid, p_viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case coalesce((select s.share_status from partner_settings s where s.user_id = p_owner), 'friends')
    when 'everyone' then true
    when 'friends' then public.partner_are_friends(p_owner, p_viewer)
    else false
  end;
$$;

-- -----------------------------------------------------------------------------
-- Presence
-- -----------------------------------------------------------------------------

-- "I am here" (and, while a timer runs, when it started and ends). Called every
-- ~45 seconds while the app is open.
create or replace function public.partner_heartbeat(
  p_started timestamptz default null,
  p_until   timestamptz default null,
  p_co      uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  -- A session end more than 4 hours away is not a real timer.
  if p_until is not null and p_until > now() + interval '4 hours' then
    p_until := now() + interval '4 hours';
  end if;

  -- A session id that is not ours (or does not exist) is dropped, not trusted.
  if p_co is not null and not exists (
    select 1 from co_session_members m where m.session_id = p_co and m.user_id = v_uid and m.status = 'joined'
  ) then
    p_co := null;
  end if;

  insert into reader_presence (user_id, last_seen, reading_started_at, reading_until, co_session_id)
  values (v_uid, now(), p_started, p_until, p_co)
  on conflict (user_id) do update
    set last_seen = excluded.last_seen,
        reading_started_at = excluded.reading_started_at,
        reading_until = excluded.reading_until,
        co_session_id = excluded.co_session_id;
end;
$$;

-- The "N people are reading right now" number: an anonymous total that counts
-- everyone with a running timer, including people who hide their status.
create or replace function public.partner_readers_now()
returns int
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int
  from reader_presence rp
  where rp.last_seen > now() - interval '90 seconds'
    and rp.reading_until > now();
$$;

-- -----------------------------------------------------------------------------
-- Lists
-- -----------------------------------------------------------------------------

-- Common shape of every list below. relation: 'friend' | 'request_sent' |
-- 'request_received' | 'none'. is_online / reading_until are null/false unless
-- the person lets the caller see them.
create type partner_row as (
  user_id          uuid,
  display_name     text,
  avatar_url       text,
  relation         text,
  friendship_id    uuid,
  is_online        boolean,
  reading_until    timestamptz,
  co_session_id    uuid
);

create or replace function public.partner_list_friends()
returns setof partner_row
language sql
stable
security definer
set search_path = public
as $$
  select
    pp.id,
    pp.display_name,
    pp.avatar_url,
    'friend'::text,
    f.id,
    (vis.ok and rp.last_seen > now() - interval '90 seconds') as is_online,
    case when vis.ok and rp.last_seen > now() - interval '90 seconds' and rp.reading_until > now()
         then rp.reading_until end,
    case when vis.ok and rp.last_seen > now() - interval '90 seconds' and rp.reading_until > now()
         then rp.co_session_id end
  from friendships f
  join public_profiles pp
    on pp.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  left join reader_presence rp on rp.user_id = pp.id
  cross join lateral (select public.partner_can_see(pp.id, auth.uid()) as ok) vis
  where f.status = 'accepted'
    and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
  order by
    (vis.ok and rp.reading_until > now() and rp.last_seen > now() - interval '90 seconds') desc nulls last,
    (vis.ok and rp.last_seen > now() - interval '90 seconds') desc nulls last,
    lower(pp.display_name);
$$;

-- Everyone who is online right now and lets me see it (friends included).
create or replace function public.partner_list_online(p_limit int default 100)
returns setof partner_row
language sql
stable
security definer
set search_path = public
as $$
  select
    pp.id,
    pp.display_name,
    pp.avatar_url,
    case
      when f.status = 'accepted' then 'friend'
      when f.status = 'pending' and f.requester_id = auth.uid() then 'request_sent'
      when f.status = 'pending' then 'request_received'
      else 'none'
    end,
    f.id,
    true,
    case when rp.reading_until > now() then rp.reading_until end,
    case when rp.reading_until > now() then rp.co_session_id end
  from reader_presence rp
  join public_profiles pp on pp.id = rp.user_id
  left join friendships f
    on least(f.requester_id, f.addressee_id) = least(auth.uid(), pp.id)
   and greatest(f.requester_id, f.addressee_id) = greatest(auth.uid(), pp.id)
  where auth.uid() is not null
    and rp.user_id <> auth.uid()
    and rp.last_seen > now() - interval '90 seconds'
    and public.partner_can_see(rp.user_id, auth.uid())
  order by (rp.reading_until > now()) desc, lower(pp.display_name)
  limit least(greatest(p_limit, 1), 200);
$$;

-- Makes user text safe inside LIKE: \, % and _ lose their special meaning.
create or replace function public.partner_like_escape(p_text text)
returns text
language sql
immutable
as $$
  select replace(replace(replace(p_text, '\', '\\'), '%', '\%'), '_', '\_');
$$;

-- Find people by name (or Telegram username) to send a friend request. Finds
-- anyone who accepts requests, whatever their status setting; shows presence
-- only where the person allows it.
create or replace function public.partner_search(p_query text)
returns setof partner_row
language sql
stable
security definer
set search_path = public
as $$
  with q as (
    select regexp_replace(trim(coalesce(p_query, '')), '^@', '') as term
  )
  select
    pp.id,
    pp.display_name,
    pp.avatar_url,
    case
      when f.status = 'accepted' then 'friend'
      when f.status = 'pending' and f.requester_id = auth.uid() then 'request_sent'
      when f.status = 'pending' then 'request_received'
      else 'none'
    end,
    f.id,
    (vis.ok and rp.last_seen > now() - interval '90 seconds'),
    case when vis.ok and rp.last_seen > now() - interval '90 seconds' and rp.reading_until > now()
         then rp.reading_until end,
    case when vis.ok and rp.last_seen > now() - interval '90 seconds' and rp.reading_until > now()
         then rp.co_session_id end
  from q
  join public_profiles pp
    on length(q.term) >= 2
   and (pp.display_name ilike '%' || public.partner_like_escape(q.term) || '%'
        or pp.telegram_username ilike public.partner_like_escape(q.term) || '%')
  left join friendships f
    on least(f.requester_id, f.addressee_id) = least(auth.uid(), pp.id)
   and greatest(f.requester_id, f.addressee_id) = greatest(auth.uid(), pp.id)
  left join partner_settings ps on ps.user_id = pp.id
  left join reader_presence rp on rp.user_id = pp.id
  cross join lateral (select public.partner_can_see(pp.id, auth.uid()) as ok) vis
  where auth.uid() is not null
    and pp.id <> auth.uid()
    and (coalesce(ps.accept_requests, true) or f.id is not null)
  order by (f.status = 'accepted') desc nulls last, lower(pp.display_name)
  limit 30;
$$;

-- Friend requests waiting on me (direction 'incoming') or sent by me ('outgoing').
create type partner_request as (
  friendship_id uuid,
  user_id       uuid,
  display_name  text,
  avatar_url    text,
  direction     text
);

create or replace function public.partner_requests()
returns setof partner_request
language sql
stable
security definer
set search_path = public
as $$
  select
    f.id,
    pp.id,
    pp.display_name,
    pp.avatar_url,
    case when f.addressee_id = auth.uid() then 'incoming' else 'outgoing' end
  from friendships f
  join public_profiles pp
    on pp.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  where f.status = 'pending'
    and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
  order by (f.addressee_id = auth.uid()) desc, f.created_at desc;
$$;

-- -----------------------------------------------------------------------------
-- Friend requests
-- -----------------------------------------------------------------------------

create or replace function public.partner_friend_request(p_to uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_existing friendships%rowtype;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  if p_to is null or p_to = v_uid then
    raise exception 'Invalid user';
  end if;
  if not exists (select 1 from profiles where id = p_to) then
    raise exception 'Invalid user';
  end if;

  select * into v_existing
  from friendships f
  where least(f.requester_id, f.addressee_id) = least(v_uid, p_to)
    and greatest(f.requester_id, f.addressee_id) = greatest(v_uid, p_to);

  if found then
    -- They already asked me: asking back just accepts.
    if v_existing.status = 'pending' and v_existing.addressee_id = v_uid then
      update friendships set status = 'accepted', responded_at = now() where id = v_existing.id;
    end if;
    return;
  end if;

  if not coalesce((select s.accept_requests from partner_settings s where s.user_id = p_to), true) then
    raise exception 'This reader does not accept friend requests';
  end if;

  insert into friendships (requester_id, addressee_id) values (v_uid, p_to);
end;
$$;

create or replace function public.partner_friend_respond(p_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  if p_accept then
    update friendships
    set status = 'accepted', responded_at = now()
    where id = p_id and addressee_id = auth.uid() and status = 'pending';
  else
    delete from friendships where id = p_id and addressee_id = auth.uid() and status = 'pending';
  end if;
end;
$$;

-- Unfriend, or cancel a request I sent, or decline one.
create or replace function public.partner_friend_remove(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  delete from friendships f
  where least(f.requester_id, f.addressee_id) = least(auth.uid(), p_user)
    and greatest(f.requester_id, f.addressee_id) = greatest(auth.uid(), p_user);
end;
$$;

-- -----------------------------------------------------------------------------
-- Reading together
-- -----------------------------------------------------------------------------

create type co_session_info as (
  session_id   uuid,
  started_at   timestamptz,
  duration_sec int
);

-- Starts a session now (or at p_started) with me as the host and invites my
-- friends. Only friends who accept invites are invited; anyone else in the list
-- is silently skipped.
create or replace function public.co_create(p_started timestamptz, p_duration int, p_invitees uuid[])
returns co_session_info
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_start timestamptz := coalesce(p_started, now());
  v_dur int := coalesce(p_duration, 1800);
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  if v_dur < 60 or v_dur > 14400 then
    raise exception 'Invalid duration';
  end if;

  -- Housekeeping: sessions are only meaningful while they run.
  delete from co_sessions where started_at < now() - interval '2 days';

  insert into co_sessions (host_id, started_at, duration_sec) values (v_uid, v_start, v_dur) returning id into v_id;
  insert into co_session_members (session_id, user_id, status) values (v_id, v_uid, 'joined');

  insert into co_session_members (session_id, user_id, status, invited_by)
  select v_id, u, 'invited', v_uid
  from unnest(coalesce(p_invitees, '{}'::uuid[])) as u
  where u <> v_uid
    and public.partner_are_friends(v_uid, u)
    and coalesce((select s.accept_invites from partner_settings s where s.user_id = u), true)
  on conflict do nothing;

  return (v_id, v_start, v_dur)::co_session_info;
end;
$$;

-- Add more friends to a session I am in.
create or replace function public.co_invite(p_session uuid, p_users uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  if not exists (
    select 1 from co_session_members m where m.session_id = p_session and m.user_id = v_uid and m.status = 'joined'
  ) then
    raise exception 'Not in this session';
  end if;

  insert into co_session_members (session_id, user_id, status, invited_by)
  select p_session, u, 'invited', v_uid
  from unnest(coalesce(p_users, '{}'::uuid[])) as u
  where u <> v_uid
    and public.partner_are_friends(v_uid, u)
    and coalesce((select s.accept_invites from partner_settings s where s.user_id = u), true)
  on conflict do nothing;
end;
$$;

-- Join a friend who is reading right now: turns their running timer into a
-- shared session (if it is not one yet) and adds me to it. The session keeps
-- the friend's own start and end, so everyone finishes together.
create or replace function public.co_join_friend(p_friend uuid)
returns co_session_info
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_rp reader_presence%rowtype;
  v_session co_sessions%rowtype;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  if not public.partner_are_friends(v_uid, p_friend) or not public.partner_can_see(p_friend, v_uid) then
    raise exception 'Not available';
  end if;

  select * into v_rp from reader_presence where user_id = p_friend;
  if not found
     or v_rp.last_seen <= now() - interval '90 seconds'
     or v_rp.reading_until is null
     or v_rp.reading_until <= now()
     or v_rp.reading_started_at is null then
    raise exception 'This friend is not reading right now';
  end if;

  if v_rp.co_session_id is not null then
    select * into v_session from co_sessions where id = v_rp.co_session_id;
  end if;

  if v_session.id is null then
    insert into co_sessions (host_id, started_at, duration_sec)
    values (
      p_friend,
      v_rp.reading_started_at,
      greatest(60, least(14400, extract(epoch from (v_rp.reading_until - v_rp.reading_started_at))::int))
    )
    returning * into v_session;

    insert into co_session_members (session_id, user_id, status) values (v_session.id, p_friend, 'joined');
    update reader_presence set co_session_id = v_session.id where user_id = p_friend;
  end if;

  insert into co_session_members (session_id, user_id, status, invited_by)
  values (v_session.id, v_uid, 'joined', p_friend)
  on conflict (session_id, user_id) do update set status = 'joined';

  return (v_session.id, v_session.started_at, v_session.duration_sec)::co_session_info;
end;
$$;

-- Answer an invitation. Accepting returns the session's start and length so the
-- app can run the same countdown; an invitation to a session that has already
-- ended is refused.
create or replace function public.co_respond(p_session uuid, p_accept boolean)
returns co_session_info
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_session co_sessions%rowtype;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  select * into v_session from co_sessions where id = p_session;
  if not found or not exists (
    select 1 from co_session_members m where m.session_id = p_session and m.user_id = v_uid
  ) then
    raise exception 'Not available';
  end if;

  if not p_accept then
    update co_session_members set status = 'declined'
    where session_id = p_session and user_id = v_uid and status = 'invited';
    return null;
  end if;

  if v_session.started_at + make_interval(secs => v_session.duration_sec) <= now() then
    raise exception 'This session has ended';
  end if;

  update co_session_members set status = 'joined'
  where session_id = p_session and user_id = v_uid and status in ('invited', 'joined');

  return (v_session.id, v_session.started_at, v_session.duration_sec)::co_session_info;
end;
$$;

-- Invitations waiting on me, for sessions that are still running.
create type co_invite as (
  session_id   uuid,
  host_id      uuid,
  host_name    text,
  host_avatar  text,
  started_at   timestamptz,
  duration_sec int
);

create or replace function public.co_invites()
returns setof co_invite
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.host_id,
    hp.display_name,
    hp.avatar_url,
    s.started_at,
    s.duration_sec
  from co_session_members m
  join co_sessions s on s.id = m.session_id
  join public_profiles hp on hp.id = s.host_id
  where m.user_id = auth.uid()
    and m.status = 'invited'
    and s.started_at + make_interval(secs => s.duration_sec) > now()
  order by s.started_at desc
  limit 20;
$$;

-- Who is in a session (for the avatars row on the timer): everyone who joined,
-- and those still invited, to anyone who is in it.
create type co_member as (
  user_id      uuid,
  display_name text,
  avatar_url   text,
  status       text
);

create or replace function public.co_members(p_session uuid)
returns setof co_member
language sql
stable
security definer
set search_path = public
as $$
  select m.user_id, pp.display_name, pp.avatar_url, m.status
  from co_session_members m
  join public_profiles pp on pp.id = m.user_id
  where m.session_id = p_session
    and m.status in ('joined', 'invited')
    and exists (
      select 1 from co_session_members me
      where me.session_id = p_session and me.user_id = auth.uid() and me.status = 'joined'
    )
  order by (m.status = 'joined') desc, m.created_at;
$$;

-- -----------------------------------------------------------------------------
-- Who may call what: signed-in users only, never anonymous visitors.
-- -----------------------------------------------------------------------------

revoke all on function
  public.partner_like_escape(text),
  public.partner_are_friends(uuid, uuid),
  public.partner_can_see(uuid, uuid),
  public.partner_heartbeat(timestamptz, timestamptz, uuid),
  public.partner_readers_now(),
  public.partner_list_friends(),
  public.partner_list_online(int),
  public.partner_search(text),
  public.partner_requests(),
  public.partner_friend_request(uuid),
  public.partner_friend_respond(uuid, boolean),
  public.partner_friend_remove(uuid),
  public.co_create(timestamptz, int, uuid[]),
  public.co_invite(uuid, uuid[]),
  public.co_join_friend(uuid),
  public.co_respond(uuid, boolean),
  public.co_invites(),
  public.co_members(uuid)
from public, anon;

grant execute on function
  public.partner_like_escape(text),
  public.partner_heartbeat(timestamptz, timestamptz, uuid),
  public.partner_readers_now(),
  public.partner_list_friends(),
  public.partner_list_online(int),
  public.partner_search(text),
  public.partner_requests(),
  public.partner_friend_request(uuid),
  public.partner_friend_respond(uuid, boolean),
  public.partner_friend_remove(uuid),
  public.co_create(timestamptz, int, uuid[]),
  public.co_invite(uuid, uuid[]),
  public.co_join_friend(uuid),
  public.co_respond(uuid, boolean),
  public.co_invites(),
  public.co_members(uuid)
to authenticated;

-- partner_are_friends / partner_can_see are internal helpers: the app does not
-- call them directly.

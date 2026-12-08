-- =============================================================================
-- 0044_partner_finished_count.sql
--
-- Shows how many books each reader has finished, next to their name in the
-- friends, Global and search lists of Kitobxonlar. Builds on 0042 and 0043.
--
-- partner_row gets a finished_count column, so the lists that return it are
-- dropped and recreated (a function cannot change its row type in place). The
-- unused partner_list_online (replaced by the Global list) is dropped for good.
-- Only the number is exposed, never which books.
-- =============================================================================

drop function if exists public.partner_list_friends();
drop function if exists public.partner_list_online(int);
drop function if exists public.partner_search(text);
drop function if exists public.partner_list_global(int, int);

alter type partner_row add attribute finished_count int;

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
         then rp.co_session_id end,
    (select count(*)::int from reading_progress rp2 where rp2.user_id = pp.id and rp2.reading_status = 'finished')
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
         then rp.co_session_id end,
    (select count(*)::int from reading_progress rp2 where rp2.user_id = pp.id and rp2.reading_status = 'finished')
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

create or replace function public.partner_list_global(p_limit int default 50, p_offset int default 0)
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
    coalesce(vis.ok and rp.last_seen > now() - interval '90 seconds', false),
    case when vis.ok and rp.last_seen > now() - interval '90 seconds' and rp.reading_until > now()
         then rp.reading_until end,
    case when vis.ok and rp.last_seen > now() - interval '90 seconds' and rp.reading_until > now()
         then rp.co_session_id end,
    (select count(*)::int from reading_progress rp2 where rp2.user_id = pp.id and rp2.reading_status = 'finished')
  from public_profiles pp
  left join friendships f
    on least(f.requester_id, f.addressee_id) = least(auth.uid(), pp.id)
   and greatest(f.requester_id, f.addressee_id) = greatest(auth.uid(), pp.id)
  left join partner_settings ps on ps.user_id = pp.id
  left join reader_presence rp on rp.user_id = pp.id
  cross join lateral (select public.partner_can_see(pp.id, auth.uid()) as ok) vis
  where auth.uid() is not null
    and pp.id <> auth.uid()
    and trim(pp.display_name) <> ''
    and (coalesce(ps.accept_requests, true) or f.id is not null)
  order by
    coalesce(vis.ok and rp.reading_until > now() and rp.last_seen > now() - interval '90 seconds', false) desc,
    coalesce(vis.ok and rp.last_seen > now() - interval '90 seconds', false) desc,
    lower(pp.display_name),
    pp.id
  limit least(greatest(p_limit, 1), 200)
  offset greatest(p_offset, 0);
$$;

revoke all on function
  public.partner_list_friends(),
  public.partner_search(text),
  public.partner_list_global(int, int)
from public, anon;

grant execute on function
  public.partner_list_friends(),
  public.partner_search(text),
  public.partner_list_global(int, int)
to authenticated;

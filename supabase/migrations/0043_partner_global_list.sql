-- =============================================================================
-- 0043_partner_global_list.sql
--
-- The "Global" tab of Kitobxonlar: every reader in the app, not only the ones
-- online right now. Builds on 0042_reading_partners.sql (run that first).
--
-- Same shape and the same privacy rules as the other lists: a person's online /
-- reading status is shown only to someone allowed to see it (partner_can_see);
-- everyone else appears as a plain name and avatar. People who turned off friend
-- requests are left out, unless they are already a friend or have a request open
-- with the caller. Order: reading now, then online, then everyone else by name.
-- Paged with p_limit / p_offset (at most 200 per call).
-- =============================================================================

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
         then rp.co_session_id end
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

revoke all on function public.partner_list_global(int, int) from public, anon;
grant execute on function public.partner_list_global(int, int) to authenticated;

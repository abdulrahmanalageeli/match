-- A coarse, positive-only signal for someone deciding whether to send a request: how quickly this member
-- usually answers the requests they receive. Shown only after three answered requests in 90 days, only as
-- "within a day" or "within a few days", and only to a member who could be introduced to them.
create function public.marriage_responsiveness(member_id uuid) returns text
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=marriage.require_member(); answered integer; middle double precision;
begin
  if me=member_id or not marriage.compatible(me,member_id) then return null; end if;
  select count(*), percentile_cont(0.5) within group (order by extract(epoch from (coalesce(r.analytics_accepted_at,r.closed_at,r.updated_at)-r.created_at)))
    into answered, middle
  from marriage.member_requests r
  where r.recipient_id=marriage_responsiveness.member_id and r.created_at>now()-interval '90 days'
    and (r.analytics_accepted_at is not null or r.status='declined');
  if answered<3 then return null; end if;
  return case when middle<=86400 then 'day' when middle<=259200 then 'days' else null end;
end $$;
revoke all on function public.marriage_responsiveness(uuid) from public,anon,authenticated,service_role;
grant execute on function public.marriage_responsiveness(uuid) to authenticated;

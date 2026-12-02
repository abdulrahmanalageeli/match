-- A recipient may attach one of three fixed, kind reasons to a decline. Only the member who sent
-- that request can read it. The decline itself still runs through marriage_act unchanged.
alter table marriage.member_requests add column decline_reason text
  check (decline_reason is null or decline_reason in ('not_ready','distance','not_compatible'));

create function public.marriage_decline(request_id uuid, reason_code text default null) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=marriage.require_member(); done boolean;
begin
  if reason_code is not null and reason_code not in ('not_ready','distance','not_compatible') then
    raise exception 'سبب الاعتذار غير معروف.' using errcode='22023';
  end if;
  done:=public.marriage_act(request_id,'decline',null);
  if reason_code is not null then
    update marriage.member_requests r set decline_reason=reason_code
    where r.id=marriage_decline.request_id and r.recipient_id=me and r.status='declined';
  end if;
  return done;
end $$;

create function public.marriage_decline_reasons() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(r.id,r.decline_reason),'{}'::jsonb)
  from marriage.member_requests r
  where r.requester_id=marriage.require_member() and r.status='declined' and r.decline_reason is not null;
$$;

revoke all on function public.marriage_decline(uuid,text),public.marriage_decline_reasons() from public,anon,authenticated,service_role;
grant execute on function public.marriage_decline(uuid,text),public.marriage_decline_reasons() to authenticated;

-- 1) Kind closing messages. The member who ends an accepted introduction may attach one of four fixed,
--    kind messages. Free text is never accepted, so nothing hurtful can be sent at a moment that can't be
--    answered. The message is set once, only by the member who ended it, and only both members can read it.
alter table marriage.member_requests add column closing_message text
  check (closing_message is null or closing_message in ('thanks','best_wishes','not_fit','not_ready'));

create function public.marriage_closing_message(request_id uuid, message_code text) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=marriage.require_member(); changed int;
begin
  if message_code is null or message_code not in ('thanks','best_wishes','not_fit','not_ready') then
    raise exception 'رسالة الختام غير معروفة.' using errcode='22023';
  end if;
  update marriage.member_requests r set closing_message=message_code
  where r.id=marriage_closing_message.request_id and r.status='cancelled' and r.notice_resolution='ended'
    and r.analytics_closed_by=me and r.closing_message is null;
  get diagnostics changed=row_count;
  if changed=0 and not exists(select from marriage.member_requests r where r.id=marriage_closing_message.request_id
      and r.analytics_closed_by=me and r.closing_message=message_code) then
    raise exception 'لا يمكن إرسال رسالة ختام لهذا التعارف.' using errcode='42501';
  end if;
  return true;
end $$;

-- Both members see the message in their past introductions, unless either has since blocked or reported the other.
create function public.marriage_closing_messages() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(r.id,jsonb_build_object('code',r.closing_message,'mine',r.analytics_closed_by=me.id)),'{}'::jsonb)
  from (select marriage.require_member() id) me
  join marriage.member_requests r on me.id in (r.requester_id,r.recipient_id)
  where r.closing_message is not null and r.status='cancelled'
    and not exists(select from marriage.blocks b where (b.member_id,b.blocked_id) in
      ((r.requester_id,r.recipient_id),(r.recipient_id,r.requester_id)))
    and not exists(select from marriage.reports p where (p.member_id,p.reported_id) in
      ((r.requester_id,r.recipient_id),(r.recipient_id,r.requester_id)));
$$;

-- 2) Outcomes, by explicit choice only. A member may tell Wudayn they are engaged or married. It records
--    the stage and the date for this account alone: never who with, never shown to anyone, never inferred.
--    Withdrawing deletes the row. Deleting the account deletes it too.
create table marriage.journey_outcomes (
  member_id uuid primary key references marriage.members(id) on delete cascade,
  stage text not null check (stage in ('engaged','married')),
  recorded_at timestamptz not null default now()
);
alter table marriage.journey_outcomes enable row level security;
revoke all on marriage.journey_outcomes from public, anon, authenticated;

create function public.marriage_journey_outcome(stage text default null, share boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=marriage.require_member();
begin
  if share is true then
    if stage is null or stage not in ('engaged','married') then
      raise exception 'اختر الخطوبة أو الزواج.' using errcode='22023';
    end if;
    insert into marriage.journey_outcomes(member_id,stage) values(me,marriage_journey_outcome.stage)
    on conflict (member_id) do update set stage=excluded.stage, recorded_at=now();
  elsif share is false then
    delete from marriage.journey_outcomes o where o.member_id=me;
  end if;
  return (select jsonb_build_object('stage',o.stage,'recordedAt',o.recorded_at) from marriage.journey_outcomes o where o.member_id=me);
end $$;

revoke all on function public.marriage_closing_message(uuid,text),public.marriage_closing_messages(),
  public.marriage_journey_outcome(text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.marriage_closing_message(uuid,text),public.marriage_closing_messages(),
  public.marriage_journey_outcome(text,boolean) to authenticated;

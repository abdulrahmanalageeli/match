-- «تحدثنا عنه»: each member of an accepted introduction may tick the questions of their shared reading
-- they have talked about. Both members of that introduction can see each other's ticks; nobody else can.
create table marriage.deep_discussed (
  request_id uuid not null references marriage.member_requests(id) on delete cascade,
  member_id uuid not null references marriage.members(id) on delete cascade,
  question_key text not null check (question_key ~ '^[a-z0-9-]{1,40}:[0-9]{1,2}$'),
  created_at timestamptz not null default now(),
  primary key (request_id, member_id, question_key)
);
alter table marriage.deep_discussed enable row level security;
revoke all on marriage.deep_discussed from public, anon, authenticated;

create function public.marriage_deep_discussed(request_id uuid, question_key text default null, done boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=marriage.require_member();
begin
  if not exists(select 1 from marriage.member_requests r where r.id=marriage_deep_discussed.request_id and r.status='accepted' and me in(r.requester_id,r.recipient_id)) then
    raise exception 'التعارف غير متاح.' using errcode='42501';
  end if;
  if question_key is not null and done is true then
    if (select count(*) from marriage.deep_discussed d where d.request_id=marriage_deep_discussed.request_id and d.member_id=me)>=80 then
      raise exception 'وصلت للحد الأقصى من الأسئلة المحددة.' using errcode='22023';
    end if;
    insert into marriage.deep_discussed(request_id,member_id,question_key) values(marriage_deep_discussed.request_id,me,marriage_deep_discussed.question_key) on conflict do nothing;
  elsif question_key is not null and done is false then
    delete from marriage.deep_discussed d where d.request_id=marriage_deep_discussed.request_id and d.member_id=me and d.question_key=marriage_deep_discussed.question_key;
  end if;
  return jsonb_build_object(
    'mine',coalesce((select jsonb_agg(d.question_key order by d.question_key) from marriage.deep_discussed d where d.request_id=marriage_deep_discussed.request_id and d.member_id=me),'[]'::jsonb),
    'peer',coalesce((select jsonb_agg(d.question_key order by d.question_key) from marriage.deep_discussed d where d.request_id=marriage_deep_discussed.request_id and d.member_id<>me),'[]'::jsonb));
end $$;
revoke all on function public.marriage_deep_discussed(uuid,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.marriage_deep_discussed(uuid,text,boolean) to authenticated;

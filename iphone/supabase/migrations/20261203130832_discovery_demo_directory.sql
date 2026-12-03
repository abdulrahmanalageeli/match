-- Staff can moderate simulator identities without creating Auth users, real
-- member records, receipts, or production matches.
create table marriage.discovery_demo_members (
  persona text primary key,
  audit_id uuid not null unique,
  review_status text not null default 'approved' check (review_status in ('pending','approved')),
  suspended boolean not null default false,
  paused boolean not null default false,
  edits jsonb not null default '{}'::jsonb,
  revision integer not null default 1
);
alter table marriage.discovery_demo_members enable row level security;
revoke all on marriage.discovery_demo_members from public, anon, authenticated, service_role;
insert into marriage.discovery_demo_members(persona,audit_id)
select key, md5('wudayn:discovery-demo:' || key)::uuid from (
  select 'p' || lpad(i::text,2,'0') key from generate_series(1,18) i
  union all select 'wp' || lpad(i::text,2,'0') from generate_series(1,20) i
) seeds;

-- Public projection of catalog-only fields; staff reasons and revisions stay private.
create function public.wudayn_demo_directory_state() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(persona,
    case when suspended or review_status <> 'approved' then '{"available":false}'::jsonb
         when paused then edits || '{"available":false,"canChat":true}'::jsonb
         else edits || '{"available":true}'::jsonb end), '{}'::jsonb)
  from marriage.discovery_demo_members where revision > 1
$$;

create function marriage.admin_demo_directory(persona_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare staff marriage.staff_accounts := marriage.require_staff(array['owner','reviewer','moderator']);
  subject marriage.discovery_demo_members;
begin
  if persona_key is not null then
    select * into subject from marriage.discovery_demo_members where persona=persona_key;
    if not found or (staff.role='moderator' and not subject.suspended) then
      raise exception 'الملف غير متاح للمراجعة.' using errcode='P0002';
    end if;
    insert into marriage.staff_audit(actor_id,actor_name,actor_role,action,target_type,target_id,reason,result)
    values(staff.user_id,staff.display_name,staff.role,'member_viewed','member',subject.audit_id,'فتح ملف تجريبي',jsonb_build_object('memberId','demo-'||persona_key));
  end if;
  return (select coalesce(jsonb_object_agg(persona, edits || jsonb_build_object('status',review_status,
    'suspended',suspended,'paused',paused,'revision',revision::text)), '{}'::jsonb)
    from marriage.discovery_demo_members where (persona_key is null or persona=persona_key)
      and (staff.role <> 'moderator' or suspended));
end $$;
create function public.wudayn_admin_demo_directory(persona_key text default null) returns jsonb
language sql security invoker set search_path='' as $$ select marriage.admin_demo_directory($1) $$;

create function marriage.admin_demo_action(persona_key text, decision text, changes jsonb,
  expected_revision text, note text, operation_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare staff marriage.staff_accounts := marriage.require_staff(array['owner','reviewer','moderator']);
  subject marriage.discovery_demo_members; previous marriage.staff_audit; fingerprint text;
begin
  if operation_id is null or expected_revision is null or length(btrim(coalesce(note,''))) not between 3 and 500
    or decision is null or decision not in ('approve','return_pending','suspend','restore','pause','resume','edit_profile')
    or jsonb_typeof(changes) is distinct from 'object'
    or (decision<>'edit_profile' and changes<>'{}'::jsonb) then
    raise exception 'أدخل إجراءً وسببًا صالحين.' using errcode='22023';
  end if;
  if staff.role='reviewer' and decision not in ('approve','return_pending')
    or staff.role='moderator' and decision <> 'restore' then
    raise exception 'لا تملك صلاحية هذا الإجراء.' using errcode='42501';
  end if;
  if decision='edit_profile' and (not (changes ?& array['displayName','profession','bio'])
    or changes - array['displayName','profession','bio'] <> '{}'::jsonb or exists(
      select 1 from jsonb_each(changes) e where jsonb_typeof(e.value)<>'string'
        or length(btrim(changes->>e.key)) not between 1 and case e.key when 'displayName' then 60 when 'profession' then 100 else 1200 end
    )) then raise exception 'راجع الاسم والمهنة والنبذة.' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(staff.user_id::text||operation_id::text,0));
  fingerprint := md5(jsonb_build_array(persona_key,decision,changes,expected_revision,btrim(note))::text);
  select * into previous from marriage.staff_audit where actor_id=staff.user_id and request_id=operation_id;
  if found then
    if previous.request_fingerprint is distinct from fingerprint then raise exception 'أعيد استخدام معرّف إجراء مختلف.' using errcode='22023'; end if;
    return;
  end if;
  select * into subject from marriage.discovery_demo_members where persona=persona_key for update;
  if not found or (staff.role='moderator' and not subject.suspended) then raise exception 'الملف غير متاح للمراجعة.' using errcode='P0002'; end if;
  if expected_revision <> subject.revision::text then raise exception 'تغيّر الملف. أعد فتحه قبل اتخاذ القرار.' using errcode='40001'; end if;
  if (decision='approve' and (subject.suspended or subject.review_status<>'pending'))
    or (decision='restore' and not subject.suspended) or (decision='suspend' and subject.suspended)
    or (decision='return_pending' and (subject.suspended or subject.review_status='pending')) then
    raise exception 'حالة الملف لا تسمح بهذا الإجراء.' using errcode='22023';
  end if;
  update marriage.discovery_demo_members set
    review_status=case when decision='approve' then 'approved' when decision in ('suspend','restore','return_pending') then 'pending' else review_status end,
    suspended=case when decision='suspend' then true when decision='restore' then false else suspended end,
    paused=case when decision='pause' then true when decision='resume' then false else paused end,
    edits=case when decision='edit_profile' then jsonb_build_object('displayName',btrim(changes->>'displayName'),'profession',btrim(changes->>'profession'),'bio',btrim(changes->>'bio')) else edits end,
    revision=revision+1 where persona=persona_key;
  insert into marriage.staff_audit(actor_id,actor_name,actor_role,action,target_type,target_id,reason,request_id,request_fingerprint,result)
  values(staff.user_id,staff.display_name,staff.role,decision,'member',subject.audit_id,btrim(note),operation_id,fingerprint,jsonb_build_object('memberId','demo-'||persona_key));
end $$;
create function public.wudayn_admin_demo_action(persona_key text, decision text, changes jsonb, expected_revision text, reason text, request_id uuid) returns void
language sql security invoker set search_path='' as $$ select marriage.admin_demo_action($1,$2,$3,$4,$5,$6) $$;
revoke all on function public.wudayn_demo_directory_state(),
  marriage.admin_demo_directory(text),public.wudayn_admin_demo_directory(text),
  marriage.admin_demo_action(text,text,jsonb,text,text,uuid),public.wudayn_admin_demo_action(text,text,jsonb,text,text,uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.wudayn_demo_directory_state() to anon,authenticated,service_role;
grant execute on function marriage.admin_demo_directory(text),public.wudayn_admin_demo_directory(text),
  marriage.admin_demo_action(text,text,jsonb,text,text,uuid),public.wudayn_admin_demo_action(text,text,jsonb,text,text,uuid) to authenticated;

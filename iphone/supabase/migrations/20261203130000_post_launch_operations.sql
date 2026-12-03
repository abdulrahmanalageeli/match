-- Post-launch operations: staff alerts and a daily summary, legal hold,
-- suspected-minor fast path, leave reasons, AI usage monitoring, saved
-- support replies and acquisition source.
-- Push payloads never contain member names, message text or member IDs.

-- ---------------------------------------------------------------- settings
create table marriage.staff_settings (
  key text primary key check (key in ('ai_daily_threshold')),
  value jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table marriage.staff_settings enable row level security;
revoke all on marriage.staff_settings from public,anon,authenticated,service_role;
insert into marriage.staff_settings(key,value) values ('ai_daily_threshold','2000');

alter table marriage.staff_audit drop constraint staff_audit_target_type_check;
alter table marriage.staff_audit add constraint staff_audit_target_type_check check (
  target_type in ('member','report','staff','staff_invitation','family_link','verification','publication','release_policy','setting'));

-- ------------------------------------------------------------ staff alerts
create table marriage.staff_alerts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('urgent_report','minor_report','support','safety_support','ai_spend','digest')),
  title text not null check (length(title) between 3 and 120),
  body text not null check (length(body) between 3 and 400),
  page text not null check (page in ('reports','support','operations','overview')),
  roles text[] not null,
  ref_id uuid,
  day date,
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  attempts integer not null default 0
);
create index staff_alerts_recent on marriage.staff_alerts(created_at desc);
create index staff_alerts_pending on marriage.staff_alerts(created_at) where delivered_at is null;
create unique index staff_alerts_daily on marriage.staff_alerts(kind,day) where day is not null;
alter table marriage.staff_alerts enable row level security;
revoke all on marriage.staff_alerts from public,anon,authenticated,service_role;

create table marriage.staff_alert_seen (
  user_id uuid primary key references marriage.staff_accounts(user_id) on delete cascade,
  seen_at timestamptz not null default now()
);
create table marriage.staff_push_subscriptions (
  endpoint text primary key check (length(endpoint) between 20 and 2048 and endpoint like 'https://%'),
  user_id uuid not null references marriage.staff_accounts(user_id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now()
);
create index staff_push_by_user on marriage.staff_push_subscriptions(user_id);
alter table marriage.staff_alert_seen enable row level security;
alter table marriage.staff_push_subscriptions enable row level security;
revoke all on marriage.staff_alert_seen,marriage.staff_push_subscriptions from public,anon,authenticated,service_role;

create function marriage.queue_staff_alert(kind text,title text,body text,page text,roles text[],ref_id uuid default null,day date default null)
returns void language sql security definer set search_path='' as $$
 insert into marriage.staff_alerts(kind,title,body,page,roles,ref_id,day) values($1,$2,$3,$4,$5,$6,$7)
 on conflict do nothing
$$;
revoke all on function marriage.queue_staff_alert(text,text,text,text,text[],uuid,date) from public,anon,authenticated,service_role;

-- ----------------------------------------------------------- legal hold
create table marriage.legal_holds (
  member_id uuid primary key references marriage.members(id),
  reason text not null check (length(btrim(reason)) between 5 and 500),
  placed_by uuid references auth.users(id) on delete set null,
  placed_at timestamptz not null default now()
);
alter table marriage.legal_holds enable row level security;
revoke all on marriage.legal_holds from public,anon,authenticated,service_role;

-- Every deletion path (member self-deletion, staff deletion, the auth.users
-- cascade) passes through this row. The member sees a neutral message.
create function marriage.block_held_deletion() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from marriage.legal_holds h where h.member_id=old.id) then
  raise exception 'تعذّر حذف الحساب الآن. تواصل مع الدعم للمساعدة.' using errcode='55000';
 end if;
 return old;
end $$;
create trigger members_legal_hold before delete on marriage.members for each row execute function marriage.block_held_deletion();

-- Keep reported-message evidence for held members past its normal 30 days.
alter function marriage.operations_cleanup() rename to operations_cleanup_before_legal_hold;
revoke all on function marriage.operations_cleanup_before_legal_hold() from public,anon,authenticated,service_role;
create function marriage.operations_cleanup() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 update marriage.report_evidence e set expires_at=now()+interval '30 days'
 from marriage.reports r join marriage.legal_holds h on h.member_id in (r.reported_id,r.member_id)
 where e.report_id=r.id and e.expires_at<now()+interval '2 days';
 delete from marriage.staff_alerts where created_at<now()-interval '90 days';
 return marriage.operations_cleanup_before_legal_hold();
end $$;
revoke all on function marriage.operations_cleanup() from public,anon,authenticated;
grant execute on function marriage.operations_cleanup() to service_role;

create function marriage.admin_legal_hold(target uuid,action text,reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare staff marriage.staff_accounts:=marriage.require_staff(array['owner']); held marriage.legal_holds;
begin
 if action not in ('view','place','release') then raise exception 'إجراء غير صالح' using errcode='22023'; end if;
 if not exists(select 1 from marriage.members where id=target) then raise exception 'الحساب غير متاح.' using errcode='P0002'; end if;
 if action in ('place','release') and length(btrim(coalesce(reason,''))) not between 5 and 500 then
  raise exception 'اكتب سببًا واضحًا من ٥ أحرف على الأقل.' using errcode='22023'; end if;
 if action='place' then
  insert into marriage.legal_holds(member_id,reason,placed_by) values(target,btrim(reason),staff.user_id)
  on conflict(member_id) do update set reason=excluded.reason,placed_by=excluded.placed_by,placed_at=now();
 elsif action='release' then
  delete from marriage.legal_holds where member_id=target;
 end if;
 select * into held from marriage.legal_holds where member_id=target;
 insert into marriage.staff_audit(actor_id,actor_name,actor_role,action,target_type,target_id,reason,result)
 values(staff.user_id,staff.display_name,staff.role,'legal_hold_'||action,'member',target,
  coalesce(nullif(btrim(reason),''),'الاطلاع على حالة الحفظ القانوني'),jsonb_build_object('held',held.member_id is not null));
 return jsonb_build_object('held',held.member_id is not null,'reason',held.reason,'placedAt',held.placed_at,
  'placedBy',(select display_name from marriage.staff_accounts where user_id=held.placed_by));
end $$;
create function public.wudayn_admin_legal_hold(target uuid,action text,reason text default null) returns jsonb
language sql security invoker set search_path='' as $$select marriage.admin_legal_hold($1,$2,$3)$$;
revoke all on function marriage.admin_legal_hold(uuid,text,text),public.wudayn_admin_legal_hold(uuid,text,text) from public,anon;
grant execute on function marriage.admin_legal_hold(uuid,text,text),public.wudayn_admin_legal_hold(uuid,text,text) to authenticated;

-- ------------------------------------------------ reports: minor + alerts
create table marriage.safety_holds (
  member_id uuid primary key references marriage.members(id) on delete cascade,
  report_id uuid references marriage.reports(id) on delete set null,
  kind text not null check (kind in ('suspected_minor')),
  created_at timestamptz not null default now()
);
alter table marriage.safety_holds enable row level security;
revoke all on marriage.safety_holds from public,anon,authenticated,service_role;

create function marriage.minor_report_reason(reason text) returns boolean language sql immutable set search_path='' as $$
 select coalesce(reason,'') like 'يُشتبه أن العضو دون ١٨%'
$$;

-- All report entry points insert here, so one trigger covers every path.
-- A suspected minor is hidden from Discover at once (the existing staff
-- pause); staff decide after review and lift it with «استئناف الظهور».
create function marriage.report_follow_up() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if marriage.minor_report_reason(new.reason) then
  update marriage.members set paused=true where id=new.reported_id and not paused;
  if found then
   insert into marriage.safety_holds(member_id,report_id,kind) values(new.reported_id,new.id,'suspected_minor')
   on conflict(member_id) do nothing;
  end if;
  perform marriage.queue_staff_alert('minor_report','بلاغ عاجل: اشتباه بعمر دون ١٨',
   'أُخفي الحساب المبلَّغ عنه من الاستكشاف تلقائيًا حتى تراجعه. افتح البلاغات للمتابعة.','reports',array['owner','moderator'],new.id);
 elsif new.reason like 'تهديد فوري%' then
  perform marriage.queue_staff_alert('urgent_report','بلاغ عاجل: تهديد للسلامة',
   'وصل بلاغ مصنّف تهديدًا فوريًا للسلامة. افتح البلاغات لإسناده.','reports',array['owner','moderator'],new.id);
 end if;
 return null;
end $$;
create trigger reports_follow_up after insert on marriage.reports for each row execute function marriage.report_follow_up();

create function marriage.support_follow_up() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.category='safety' then
  perform marriage.queue_staff_alert('safety_support','طلب مساعدة يخص السلامة','وصل طلب مساعدة في الخصوصية والسلامة.','support',array['owner','moderator','support'],new.id);
 else
  perform marriage.queue_staff_alert('support','طلب مساعدة جديد','وصل طلب مساعدة جديد من أحد الأعضاء.','support',array['owner','moderator','support'],new.id);
 end if;
 return null;
end $$;
create trigger support_follow_up after insert on marriage.support_requests for each row execute function marriage.support_follow_up();

-- Rank suspected-minor reports with imminent threats.
create or replace function marriage.admin_reports(status_filter text,before_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform marriage.require_staff(array['owner','moderator']);
 if status_filter is null or status_filter not in ('open','resolved') then raise exception 'مرشح غير صالح'; end if;
 with cases as (
  select r.id,r.reported_id,r.reason,r.created_at,r.resolved_at,rv.assigned_to,false as dummy from marriage.reports r
  left join marriage.report_reviews rv on rv.report_id=r.id where (r.resolved_at is null)=(status_filter='open')
  union all
  select r.id,r.reported_id,r.reason,r.created_at,r.resolved_at,r.assigned_to,true from marriage.admin_test_reports r
  where (r.resolved_at is null)=(status_filter='open')
 ), ranked as (
  select c.*,((c.reason like 'تهديد فوري%' or marriage.minor_report_reason(c.reason)) and c.resolved_at is null)::int as priority from cases c
 ), page as (
  select * from ranked where before_id is null or (priority,id)<(coalesce((select priority from ranked where id=before_id),0),before_id)
  order by priority desc,id desc limit 50
 )
 select coalesce(jsonb_agg(jsonb_build_object('reportId',p.id,'reportedId',p.reported_id,'reason',p.reason,
  'reportedName',case when p.dummy then marriage.admin_member_summary(p.reported_id)->>'displayName' else pr.display_name end,
  'createdAt',p.created_at,'resolvedAt',p.resolved_at,'assignedTo',p.assigned_to,'assignedName',s.display_name,
  'isDummy',p.dummy,'urgent',p.priority=1,'minor',marriage.minor_report_reason(p.reason),
  'hasEvidence',exists(select 1 from marriage.report_evidence e where e.report_id=p.id and e.expires_at>now()),
  'revision',marriage.admin_report_revision(p.id)) order by p.priority desc,p.id desc),'[]')
 into result from page p left join marriage.profiles pr on pr.member_id=p.reported_id left join marriage.staff_accounts s on s.user_id=p.assigned_to;
 return result;
end $$;

-- Member detail: say why a profile is hidden, and the legal-hold state for owners.
alter function marriage.admin_member(uuid) rename to admin_member_before_holds;
revoke all on function marriage.admin_member_before_holds(uuid) from public,anon,authenticated;
create function marriage.admin_member(target uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb:=marriage.admin_member_before_holds(target); role text;
begin
 select s.role into role from marriage.staff_accounts s where s.user_id=marriage.staff_identity();
 return result||jsonb_build_object(
  'safetyHold',(select jsonb_build_object('kind',h.kind,'since',h.created_at) from marriage.safety_holds h where h.member_id=target),
  'legalHold',case when role='owner' then exists(select 1 from marriage.legal_holds l where l.member_id=target) end);
end $$;
revoke all on function marriage.admin_member(uuid) from public,anon;
grant execute on function marriage.admin_member(uuid) to authenticated;

-- Resuming a suspected-minor profile clears its automatic hold.
create function marriage.clear_safety_hold() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.paused and not new.paused then delete from marriage.safety_holds where member_id=new.id; end if;
 return null;
end $$;
create trigger members_clear_safety_hold after update of paused on marriage.members for each row execute function marriage.clear_safety_hold();
revoke all on function marriage.minor_report_reason(text),marriage.block_held_deletion(),marriage.report_follow_up(),marriage.support_follow_up(),marriage.clear_safety_hold() from public,anon,authenticated;

-- --------------------------------------------------------- staff inbox
create function marriage.staff_alerts_rpc(action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare staff marriage.staff_accounts:=marriage.require_staff(array['owner','reviewer','moderator','support']); seen timestamptz;
begin
 payload:=coalesce(payload,'{}');
 if action='list' then
  select s.seen_at into seen from marriage.staff_alert_seen s where s.user_id=staff.user_id;
  return jsonb_build_object(
   'items',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'kind',a.kind,'title',a.title,'body',a.body,'page',a.page,'createdAt',a.created_at,
     'unread',seen is null or a.created_at>seen) order by a.created_at desc)
    from (select * from marriage.staff_alerts a where staff.role=any(a.roles) order by a.created_at desc limit 50) a),'[]'),
   'unread',(select count(*) from marriage.staff_alerts a where staff.role=any(a.roles) and (seen is null or a.created_at>seen) and a.created_at>now()-interval '14 days'),
   'subscribed',exists(select 1 from marriage.staff_push_subscriptions p where p.user_id=staff.user_id));
 elsif action='seen' then
  insert into marriage.staff_alert_seen(user_id,seen_at) values(staff.user_id,now())
  on conflict(user_id) do update set seen_at=now();
  return jsonb_build_object('ok',true);
 elsif action='subscribe' then
  if jsonb_typeof(payload->'keys')<>'object' then raise exception 'اشتراك غير صالح' using errcode='22023'; end if;
  insert into marriage.staff_push_subscriptions(endpoint,user_id,p256dh,auth)
  values(payload->>'endpoint',staff.user_id,payload->'keys'->>'p256dh',payload->'keys'->>'auth')
  on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,created_at=now();
  if (select count(*) from marriage.staff_push_subscriptions where user_id=staff.user_id)>5 then
   delete from marriage.staff_push_subscriptions where endpoint in (select endpoint from marriage.staff_push_subscriptions
    where user_id=staff.user_id order by created_at desc offset 5);
  end if;
  return jsonb_build_object('subscribed',true);
 elsif action='unsubscribe' then
  delete from marriage.staff_push_subscriptions where user_id=staff.user_id and (payload->>'endpoint' is null or endpoint=payload->>'endpoint');
  return jsonb_build_object('subscribed',exists(select 1 from marriage.staff_push_subscriptions p where p.user_id=staff.user_id));
 end if;
 raise exception 'إجراء غير صالح' using errcode='22023';
end $$;
create function public.wudayn_staff_alerts(action text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select marriage.staff_alerts_rpc($1,$2)$$;
revoke all on function marriage.staff_alerts_rpc(text,jsonb),public.wudayn_staff_alerts(text,jsonb) from public,anon;
grant execute on function marriage.staff_alerts_rpc(text,jsonb),public.wudayn_staff_alerts(text,jsonb) to authenticated;

-- ------------------------------------------------------------ AI usage
create function marriage.ai_usage_days(days integer) returns table(day date,feature text,calls bigint)
language sql stable security definer set search_path='' as $$
 with span as (select (now() at time zone 'Asia/Riyadh')::date-(days-1) as first)
 select d,f,sum(n)::bigint from (
  select (created_at at time zone 'Asia/Riyadh')::date d,'opener'::text f,count(*) n from marriage.ai_usage where feature='opener' group by 1
  union all select (created_at at time zone 'Asia/Riyadh')::date,'luna_interview',count(*) from marriage.interview_usage group by 1
  union all select day,'luna_search',sum(requests) from marriage.luna_search_usage group by 1
  union all select (created_at at time zone 'Asia/Riyadh')::date,'deep_analysis',sum(attempts) from marriage.deep_analyses where attempts>0 group by 1
  union all select (classified_at at time zone 'Asia/Riyadh')::date,'safety_screen',count(*) from marriage.conduct_screenings where classified_at is not null group by 1
  union all select usage_date,'deep_demo',sum(attempts) from marriage.demo_deep_usage group by 1
 ) x, span where d>=span.first group by d,f
$$;
revoke all on function marriage.ai_usage_days(integer) from public,anon,authenticated,service_role;

-- ---------------------------------------------------------- leave reasons
-- Anonymous on purpose: the account is about to be deleted.
create table marriage.leave_reasons (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('delete','pause')),
  reason text not null check (reason in ('married','found_outside','no_matches','price','privacy','hard_to_use','need_time','talking_to_someone','busy','other')),
  created_at timestamptz not null default now()
);
create index leave_reasons_recent on marriage.leave_reasons(created_at);
alter table marriage.leave_reasons enable row level security;
revoke all on marriage.leave_reasons from public,anon,authenticated,service_role;

create function marriage.record_leave_reason(kind text,reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=marriage.require_member();
begin
 perform marriage.consume_safety_budget(me,'leave_reason','1 day',4);
 insert into marriage.leave_reasons(kind,reason) values($1,$2);
 return true;
end $$;
create function public.wudayn_leave_reason(kind text,reason text) returns boolean
language sql security invoker set search_path='' as $$select marriage.record_leave_reason($1,$2)$$;
revoke all on function marriage.record_leave_reason(text,text),public.wudayn_leave_reason(text,text) from public,anon;
grant execute on function marriage.record_leave_reason(text,text),public.wudayn_leave_reason(text,text) to authenticated;

-- ------------------------------------------------------- acquisition
create table marriage.member_acquisition (
  member_id uuid primary key references marriage.members(id) on delete cascade,
  source text check (source ~ '^[a-z0-9_.-]{1,40}$'),
  medium text check (medium ~ '^[a-z0-9_.-]{1,40}$'),
  campaign text check (campaign ~ '^[A-Za-z0-9_.-]{1,60}$'),
  referral_code text check (referral_code ~ '^[A-Za-z0-9_-]{3,32}$'),
  referrer_host text check (referrer_host ~ '^[a-z0-9.-]{3,100}$'),
  heard_about text check (heard_about in ('friend_family','instagram','tiktok','snapchat','x','youtube','search','event','other')),
  created_at timestamptz not null default now()
);
alter table marriage.member_acquisition enable row level security;
revoke all on marriage.member_acquisition from public,anon,authenticated,service_role;

-- First touch wins for campaign fields; the self-reported answer can be set later once.
create function marriage.record_acquisition(payload jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=marriage.require_member(); clean jsonb:='{}';
begin
 payload:=coalesce(payload,'{}');
 if not exists(select 1 from marriage.members where id=me) then return false; end if;
 insert into marriage.member_acquisition(member_id,source,medium,campaign,referral_code,referrer_host,heard_about)
 values(me,lower(nullif(payload->>'source','')),lower(nullif(payload->>'medium','')),nullif(payload->>'campaign',''),
  nullif(payload->>'ref',''),lower(nullif(payload->>'referrerHost','')),nullif(payload->>'heardAbout',''))
 on conflict(member_id) do update set heard_about=coalesce(marriage.member_acquisition.heard_about,excluded.heard_about);
 return true;
exception when check_violation then
 raise exception 'بيانات غير صالحة.' using errcode='22023';
end $$;
create function public.wudayn_acquisition(payload jsonb) returns boolean
language sql security invoker set search_path='' as $$select marriage.record_acquisition($1)$$;
revoke all on function marriage.record_acquisition(jsonb),public.wudayn_acquisition(jsonb) from public,anon;
grant execute on function marriage.record_acquisition(jsonb),public.wudayn_acquisition(jsonb) to authenticated;

-- ------------------------------------------------------ saved replies
create table marriage.support_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 2 and 60),
  body text not null check (length(btrim(body)) between 3 and 3000),
  sort integer not null default 100,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table marriage.support_templates enable row level security;
revoke all on marriage.support_templates from public,anon,authenticated,service_role;
insert into marriage.support_templates(title,body,sort) values
 ('استعادة كلمة المرور','أهلًا بك، يمكنك استعادة كلمة المرور من شاشة الدخول عبر «نسيت كلمة المرور؟». لن نطلب منك كلمة المرور أو رمز الدخول هنا أبدًا. إذا لم يصلك الرابط خلال دقائق، أخبرنا هنا لنتابع معك.',10),
 ('العضوية والدفع','أهلًا بك، تُدار الاشتراكات والدفع عبر Apple. يمكنك إلغاء الاشتراك أو مراجعته من إعدادات iPhone ← اسمك ← الاشتراكات. وإذا احتجت استرداد مبلغ فيُطلب من Apple مباشرة عبر reportaproblem.apple.com.',20),
 ('مراجعة الصورة','أهلًا بك، صورتك قيد المراجعة للتأكد من مطابقتها لإرشادات وُدَين. ستصلك النتيجة داخل التطبيق، ويمكنك اختيار صورة رمزية مؤقتًا حتى ذلك الحين.',30),
 ('ظهور الملف','أهلًا بك، يظهر ملفك في الاستكشاف بعد اكتمال الأسئلة المطلوبة واعتماد العضوية. إذا أوقفت الترشيحات مؤقتًا، يمكنك استئنافها من الإعدادات.',40),
 ('ربط الأهل','أهلًا بك، يتم ربط حساب الأهل بموافقة صاحب الملف ومراجعة الفريق. أرسل لنا اسم المسؤول عن الحساب وصلة القرابة، ولا ترسل صور هويات هنا.',50),
 ('استلام بلاغ','شكرًا لتواصلك. وصلنا بلاغك وهو الآن لدى فريق السلامة للمراجعة. نحافظ على خصوصية الطرفين، ولن نُعلم الطرف الآخر بهويتك.',60);

create function marriage.support_templates_rpc(action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare staff marriage.staff_accounts:=marriage.require_staff(array['owner','moderator','support']);
begin
 payload:=coalesce(payload,'{}');
 if action in ('save','delete') and staff.role<>'owner' then raise exception 'لا تملك صلاحية هذا الإجراء.' using errcode='42501'; end if;
 if action='save' then
  if (payload->>'id') is null then
   insert into marriage.support_templates(title,body,sort,updated_by) values(btrim(payload->>'title'),btrim(payload->>'body'),coalesce((payload->>'sort')::int,100),staff.user_id);
  else
   update marriage.support_templates set title=btrim(payload->>'title'),body=btrim(payload->>'body'),updated_by=staff.user_id,updated_at=now() where id=(payload->>'id')::uuid;
  end if;
 elsif action='delete' then
  delete from marriage.support_templates where id=(payload->>'id')::uuid;
 elsif action<>'list' then raise exception 'إجراء غير صالح' using errcode='22023';
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'body',body) order by sort,title) from marriage.support_templates),'[]');
end $$;
create function public.wudayn_support_templates(action text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select marriage.support_templates_rpc($1,$2)$$;
revoke all on function marriage.support_templates_rpc(text,jsonb),public.wudayn_support_templates(text,jsonb) from public,anon;
grant execute on function marriage.support_templates_rpc(text,jsonb),public.wudayn_support_templates(text,jsonb) to authenticated;

-- ------------------------------------------- owner insights (one call)
create function marriage.admin_insights(days integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare staff marriage.staff_accounts:=marriage.require_staff(array['owner']); span integer:=least(greatest(coalesce(days,30),7),180);
begin
 return jsonb_build_object(
  'aiThreshold',(select (value#>>'{}')::int from marriage.staff_settings where key='ai_daily_threshold'),
  'aiDays',coalesce((select jsonb_agg(jsonb_build_object('day',day,'feature',feature,'calls',calls) order by day,feature) from marriage.ai_usage_days(7)),'[]'),
  'leave',coalesce((select jsonb_agg(jsonb_build_object('kind',kind,'reason',reason,'count',n) order by n desc) from
    (select kind,reason,count(*) n from marriage.leave_reasons where created_at>now()-make_interval(days=>span) group by 1,2) x),'[]'),
  'sources',coalesce((select jsonb_agg(jsonb_build_object('source',source,'count',n) order by n desc) from
    (select coalesce(heard_about,source,case when referral_code is not null then 'referral' end,'unknown') source,count(*) n
     from marriage.members m left join marriage.member_acquisition a on a.member_id=m.id
     where m.joined_at>now()-make_interval(days=>span) group by 1) x),'[]'),
  'campaigns',coalesce((select jsonb_agg(jsonb_build_object('campaign',campaign,'source',source,'count',n) order by n desc) from
    (select campaign,source,count(*) n from marriage.member_acquisition where campaign is not null and created_at>now()-make_interval(days=>span) group by 1,2 limit 20) x),'[]'),
  'waiting',jsonb_build_object(
    'reportsOpen',(select count(*) from marriage.reports where resolved_at is null),
    'reportsOverdue',(select count(*) from marriage.reports r where r.resolved_at is null and r.created_at<now()-case when r.reason like 'تهديد فوري%' or marriage.minor_report_reason(r.reason) then interval '4 hours' else interval '24 hours' end),
    'oldestReport',(select min(created_at) from marriage.reports where resolved_at is null),
    'supportOpen',(select count(*) from marriage.support_requests where status<>'resolved'),
    'supportOverdue',(select count(*) from marriage.support_requests where status='open' and created_at<now()-interval '24 hours'),
    'oldestSupport',(select min(created_at) from marriage.support_requests where status='open')),
  'span',span);
end $$;
create function marriage.admin_set_ai_threshold(threshold integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare staff marriage.staff_accounts:=marriage.require_staff(array['owner']);
begin
 if threshold is null or threshold not between 50 and 1000000 then raise exception 'اختر حدًا بين ٥٠ و١٬٠٠٠٬٠٠٠.' using errcode='22023'; end if;
 update marriage.staff_settings set value=to_jsonb(threshold),updated_by=staff.user_id,updated_at=now() where key='ai_daily_threshold';
 insert into marriage.staff_audit(actor_id,actor_name,actor_role,action,target_type,target_id,reason,result)
 values(staff.user_id,staff.display_name,staff.role,'ai_threshold_updated','setting','00000000-0000-0000-0000-000000000000','حد تنبيه استخدام الذكاء الاصطناعي',jsonb_build_object('threshold',threshold));
 return jsonb_build_object('aiThreshold',threshold);
end $$;
create function public.wudayn_admin_insights(days integer default 30) returns jsonb language sql security invoker set search_path='' as $$select marriage.admin_insights($1)$$;
create function public.wudayn_admin_ai_threshold(threshold integer) returns jsonb language sql security invoker set search_path='' as $$select marriage.admin_set_ai_threshold($1)$$;
revoke all on function marriage.admin_insights(integer),public.wudayn_admin_insights(integer),marriage.admin_set_ai_threshold(integer),public.wudayn_admin_ai_threshold(integer) from public,anon;
grant execute on function marriage.admin_insights(integer),public.wudayn_admin_insights(integer),marriage.admin_set_ai_threshold(integer),public.wudayn_admin_ai_threshold(integer) to authenticated;

-- ------------------------------------------------- worker (service role)
-- Queue the AI-spend alert and the 9am Riyadh summary, then hand out
-- undelivered alerts with their recipients' subscriptions.
create function marriage.staff_alert_batch() returns jsonb
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Riyadh')::date; used bigint; threshold int; reports int; support int; pending int; overdue int;
begin
 select coalesce(sum(calls),0) into used from marriage.ai_usage_days(1) where day=today;
 select (value#>>'{}')::int into threshold from marriage.staff_settings where key='ai_daily_threshold';
 if used>threshold then
  perform marriage.queue_staff_alert('ai_spend','استخدام الذكاء الاصطناعي تجاوز الحد اليومي',
   'تجاوز عدد طلبات الذكاء الاصطناعي اليوم الحد الذي حددته. راجع الصفحة «الصحة والنمو».','operations',array['owner'],null,today);
 end if;
 if extract(hour from now() at time zone 'Asia/Riyadh')>=9 then
  select count(*) into reports from marriage.reports where resolved_at is null;
  select count(*) into support from marriage.support_requests where status<>'resolved';
  select count(*) into pending from marriage.members where review_status='pending' and not suspended;
  select count(*) into overdue from marriage.reports r where r.resolved_at is null and r.created_at<now()-interval '24 hours';
  perform marriage.queue_staff_alert('digest','ملخص وُدَين اليومي',
   format('بلاغات مفتوحة: %s (متأخرة: %s) · طلبات مساعدة: %s · طلبات عضوية بانتظار المراجعة: %s',reports,overdue,support,pending),
   'overview',array['owner'],null,today);
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'kind',a.kind,'title',a.title,'body',a.body,'page',a.page,
   'subscriptions',coalesce((select jsonb_agg(jsonb_build_object('endpoint',p.endpoint,'keys',jsonb_build_object('p256dh',p.p256dh,'auth',p.auth)))
     from marriage.staff_push_subscriptions p join marriage.staff_accounts s on s.user_id=p.user_id and s.active where s.role=any(a.roles)),'[]')) order by a.id)
  from (select * from marriage.staff_alerts where delivered_at is null and attempts<5 and created_at>now()-interval '1 day' order by id limit 20) a),'[]');
end $$;
create function marriage.staff_alert_done(delivered bigint[],retry bigint[],invalid text[]) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 update marriage.staff_alerts set delivered_at=now() where id=any(coalesce(delivered,'{}'));
 update marriage.staff_alerts set attempts=attempts+1 where id=any(coalesce(retry,'{}'));
 delete from marriage.staff_push_subscriptions where endpoint=any(coalesce(invalid,'{}'));
 return jsonb_build_object('ok',true);
end $$;
create function public.wudayn_staff_alert_batch() returns jsonb language sql security invoker set search_path='' as $$select marriage.staff_alert_batch()$$;
create function public.wudayn_staff_alert_done(delivered bigint[],retry bigint[],invalid text[]) returns jsonb language sql security invoker set search_path='' as $$select marriage.staff_alert_done($1,$2,$3)$$;
revoke all on function marriage.staff_alert_batch(),public.wudayn_staff_alert_batch(),marriage.staff_alert_done(bigint[],bigint[],text[]),public.wudayn_staff_alert_done(bigint[],bigint[],text[]) from public,anon,authenticated;
grant execute on function marriage.staff_alert_batch(),public.wudayn_staff_alert_batch(),marriage.staff_alert_done(bigint[],bigint[],text[]),public.wudayn_staff_alert_done(bigint[],bigint[],text[]) to service_role;

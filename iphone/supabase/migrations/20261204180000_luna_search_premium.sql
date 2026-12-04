-- Luna search opens to المميزة with a small daily allowance; وسام الجدية keeps 30 a day.
-- The tier and the count are read and reserved together under the member's usage row lock.
create or replace function public.marriage_luna_search_before_publications() returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=marriage.require_discovery_member(); usage marriage.luna_search_usage; daily integer; used integer; begin
 daily:=case when marriage.is_serious(me) then 30 when marriage.is_paid(me) then 3 else 0 end;
 if daily=0 then raise exception 'البحث مع لونا متاح للعضوية المميزة ووسام الجدية.' using errcode='42501';end if;
 insert into marriage.luna_search_usage(member_id) values(me) on conflict do nothing;
 select * into usage from marriage.luna_search_usage where member_id=me for update;
 if usage.blocked then raise exception 'البحث مع لونا موقوف لهذا الحساب. تواصل مع الدعم.' using errcode='42501';end if;
 used:=case when usage.day=current_date then usage.requests else 0 end;
 if used>=daily then
  raise exception '%', case when daily=30 then 'وصلت إلى ٣٠ بحثًا اليوم. جرّب غدًا.'
   else 'استخدمت بحوث اليوم الثلاثة. ترجع بكرة، ومع وسام الجدية تصير ٣٠ بحثًا في اليوم.' end using errcode='54000';
 end if;
 update marriage.luna_search_usage set day=current_date,requests=used+1,last_used_at=now() where member_id=me;
 return jsonb_build_object('reserved',true,'daily',daily,'remaining',daily-used-1);
end $$;
revoke all on function public.marriage_luna_search_before_publications() from public,anon,authenticated,service_role;

-- Searching reads the same browse query; its Luna gate follows the reservation's tiers.
do $migration$ declare definition text; gate text:='(not marriage.is_serious(me) or exists(select 1 from marriage.luna_search_usage where member_id=me and blocked))'; begin
 definition:=pg_get_functiondef('marriage.browse(jsonb)'::regprocedure);
 if strpos(definition,gate)=0 or strpos(definition,'البحث مع لونا متاح لوسام الجدية.')=0 then raise exception 'Unexpected browse definition';end if;
 definition:=replace(definition,gate,'(not (marriage.is_paid(me) or marriage.is_serious(me)) or exists(select 1 from marriage.luna_search_usage where member_id=me and blocked))');
 definition:=replace(definition,'البحث مع لونا متاح لوسام الجدية.','البحث مع لونا متاح للعضوية المميزة ووسام الجدية.');
 execute definition;
end $migration$;

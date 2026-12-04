-- Compatibility audit fixes (2026-12-04).
--  1. «أعتذر عن نصيبي من الخطأ ثم نكمل» (repair_after_conflict D) was offered but could not be saved:
--     the save check reads marriage.question_options, which never received D.
--  2. Pair scores are stored once per pair and reused by every screen. A change to either member's
--     scoring inputs forgets their rows; the next screen recomputes only what is missing.
--     A change to any scoring function or catalog clears every row automatically.
--  3. Current-assessment pairs keep their percentage when a preferred detail is unknown
--     (another member's privacy consent, or older data). Known details still count.
--  4. Every detail a partner preference can target is required at registration.
--  5. Rejected answers explain which part failed.

-- 1 ─ Saveable repair answer.
insert into marriage.question_options(question_code,code,label,position)
select q,'D',l,4 from (values
 ('repair_after_conflict','أعتذر عن نصيبي من الخطأ ثم نكمل'),
 ('partner_repair_after_conflict','يعتذر عن نصيبه من الخطأ ثم نكمل')) v(q,l)
on conflict do nothing;

-- 2 ─ Stored pair scores.
create table marriage.pair_scores(
 viewer uuid not null references marriage.members(id) on delete cascade,
 candidate uuid not null references marriage.members(id) on delete cascade,
 fit jsonb not null, rank_value float8 not null, covered integer not null, shared integer not null,
 provisional boolean not null, distance integer,
 computed_at timestamptz not null default now(),
 primary key(viewer,candidate));
create index pair_scores_candidate on marriage.pair_scores(candidate);
alter table marriage.pair_scores enable row level security;
revoke all on marriage.pair_scores from public,anon,authenticated,service_role;

create table marriage.pair_score_state(id boolean primary key default true check(id), signature text not null);
alter table marriage.pair_score_state enable row level security;
revoke all on marriage.pair_score_state from public,anon,authenticated,service_role;

-- The sources of every function a score or recommendation distance reads.
create function marriage.pair_score_signature() returns text
language sql stable set search_path='' as $$
 select md5(string_agg(p.proname||':'||p.prosrc,'|' order by p.proname,p.prosrc))
 from pg_catalog.pg_proc p where p.pronamespace='marriage'::regnamespace
  and p.proname = any(array['basics_json','basics_json_before_courtship','basics_json_before_languages','basics_json_before_life_plans','basics_json_before_onboarding_consent','beena_json','can_answer_topic','canonical_education','canonical_option','canonical_profession','city_filter_key','common_city_possible','compare_beena','criteria_accepted','criterion_fit','criterion_fit_before_appearance','criterion_fit_before_language_matching','criterion_fit_before_nationality','current_personality_fit','current_practical_fit','current_topic_weights','expectation_credit','expectation_credit_raw','formal_windows','normalize_beena','normalize_nationality','pair_contract','pair_dimensions','pair_fit','pair_fit_before_beena','personality_fit','polygyny_accepted','preference_answer_fit','preference_answer_fit_raw','preference_evidence','preferred_criteria','profile_choice_key','reciprocal_trait_fit','recommendation_distance','residence_credit','signup_consents_json','strict_v4_conflict','structured_profile_choices','structured_profile_value'])
$$;
create function marriage.pair_scores_current() returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from marriage.pair_score_state where signature=marriage.pair_score_signature())
$$;
insert into marriage.pair_score_state values(true,marriage.pair_score_signature());

-- Stored row when current, otherwise computed on the spot (read-only, safe anywhere).
create function marriage.pair_score(a uuid,b uuid)
returns table(fit jsonb,rank_value float8,covered integer,shared integer,provisional boolean)
language sql stable set search_path='' as $$
 with hit as materialized (select s.fit,s.rank_value,s.covered,s.shared,s.provisional from marriage.pair_scores s
   where s.viewer=a and s.candidate=b and marriage.pair_scores_current())
 select * from hit
 union all
 select f.fit,f.rank_value,f.covered,f.shared,f.provisional from marriage.pair_fit(a,b) f where not exists(select 1 from hit)
$$;
create function marriage.pair_distance(a uuid,b uuid) returns integer
language sql stable set search_path='' as $$
 with hit as materialized (select s.distance from marriage.pair_scores s
   where s.viewer=a and s.candidate=b and marriage.pair_scores_current())
 select case when exists(select 1 from hit) then (select distance from hit) else marriage.recommendation_distance(a,b) end
$$;

-- Scores a viewer against every approved member of the other gender that has no stored row.
create function marriage.fill_pair_scores(me uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not marriage.pair_scores_current() then
  delete from marriage.pair_scores;
  update marriage.pair_score_state set signature=marriage.pair_score_signature();
 end if;
 insert into marriage.pair_scores(viewer,candidate,fit,rank_value,covered,shared,provisional,distance)
 select me,q.member_id,f.fit,f.rank_value,f.covered,f.shared,f.provisional,marriage.recommendation_distance(me,q.member_id)
 from marriage.profiles own
 join marriage.profiles q on q.gender<>own.gender and q.member_id<>own.member_id
 join marriage.members m on m.id=q.member_id and m.review_status='approved'
 cross join lateral marriage.pair_fit(me,q.member_id) f
 where own.member_id=me
   and not exists(select 1 from marriage.pair_scores s where s.viewer=me and s.candidate=q.member_id)
 on conflict do nothing;
end $$;

-- Any change to a member's scoring inputs forgets every stored row involving them.
create function marriage.forget_pair_scores() returns trigger
language plpgsql security definer set search_path='' as $$
declare member uuid;
begin
 foreach member in array array_remove(array[
   case when tg_op<>'INSERT' then (to_jsonb(old)->>'member_id')::uuid end,
   case when tg_op<>'DELETE' then (to_jsonb(new)->>'member_id')::uuid end],null) loop
  delete from marriage.pair_scores where viewer=member;
  delete from marriage.pair_scores where candidate=member;
 end loop;
 return null;
end $$;
-- A catalog or city change can alter every score.
create function marriage.forget_all_pair_scores() returns trigger
language plpgsql security definer set search_path='' as $$
begin delete from marriage.pair_scores; return null; end $$;

do $triggers$
declare t text;
begin
 foreach t in array array['beena_answers','beena_stories','fit_hard_requirements','fit_priorities','member_answers','member_assessment',
   'member_basics','member_interests','partner_criteria','personality_answers','preferences','profile_details','signup_consent_events'] loop
  execute format('create trigger forget_pair_scores after insert or update or delete on marriage.%I for each row execute function marriage.forget_pair_scores()',t);
 end loop;
 foreach t in array array['assessment_versions','beena_scenarios','fit_categories','fit_dimensions','personality_questions','question_options'] loop
  execute format('create trigger forget_all_pair_scores after insert or update or delete or truncate on marriage.%I for each statement execute function marriage.forget_all_pair_scores()',t);
 end loop;
end
$triggers$;
-- Saving a profile inserts its city when new; only renaming or removing a city changes scores.
create trigger forget_all_pair_scores after update or delete on marriage.cities
 for each statement execute function marriage.forget_all_pair_scores();
create trigger forget_pair_scores after insert or update of age,gender,city_id,profession or delete on marriage.profiles
 for each row execute function marriage.forget_pair_scores();

revoke all on function marriage.pair_score_signature(),marriage.pair_scores_current(),marriage.pair_score(uuid,uuid),
 marriage.pair_distance(uuid,uuid),marriage.fill_pair_scores(uuid),marriage.forget_pair_scores(),marriage.forget_all_pair_scores()
 from public,anon,authenticated,service_role;

-- Patch a function body in place; fail loudly if the expected text moved.
create function pg_temp.patch(target regprocedure,find text,replacement text) returns void language plpgsql as $$
declare body text:=pg_get_functiondef(target);
begin
 if strpos(body,find)=0 then raise exception '% changed: % not found',target,find; end if;
 execute replace(body,find,replacement);
end $$;

-- Screens read stored scores.
select pg_temp.patch('marriage.browse(jsonb)','cross join lateral marriage.pair_fit(me,p.member_id) f',
 'join marriage.pair_scores f on f.viewer=me and f.candidate=p.member_id');
select pg_temp.patch('marriage.browse(jsonb)','case when recommending then marriage.recommendation_distance(me,p.member_id) end as distance',
 'case when recommending then f.distance end as distance');
select pg_temp.patch('marriage.browse(jsonb)','perform marriage.expire_my_requests();',
 'perform marriage.expire_my_requests(); perform marriage.fill_pair_scores(me);');
select pg_temp.patch('marriage.ensure_week(uuid,date)','insert into marriage.weekly_batches',
 'perform marriage.fill_pair_scores(target);
 insert into marriage.weekly_batches');
select pg_temp.patch('marriage.ranked_week(uuid,date)','marriage.pair_fit(target,e.member_id)','marriage.pair_score(target,e.member_id)');
select pg_temp.patch('marriage.ranked_week(uuid,date)','marriage.recommendation_distance(target,p.member_id)','marriage.pair_distance(target,p.member_id)');
select pg_temp.patch('marriage.discover(integer,integer,text,uuid)','marriage.recommendation_distance(me,s.candidate_id)','marriage.pair_distance(me,s.candidate_id)');
do $callers$
declare f regprocedure;
begin
 for f in select p.oid::regprocedure from pg_proc p where p.pronamespace='marriage'::regnamespace
   and p.prosrc like '%marriage.pair_fit(%'
   and p.proname in('member_card_before_basics','match_reasons','present_week','member_state_before_admin_access',
     'discovery_card','enroll_conversation_pilot','ops_inspect','support_directory_count') loop
  execute replace(pg_get_functiondef(f),'marriage.pair_fit(','marriage.pair_score(');
 end loop;
 if exists(select 1 from pg_proc p where p.pronamespace='marriage'::regnamespace and p.prosrc like '%marriage.pair_fit(%'
   and p.proname not in('pair_fit','pair_score','fill_pair_scores')) then
  raise exception 'a pair_fit caller was not moved to stored scores';
 end if;
end
$callers$;

-- 3 ─ Unknown preferred details no longer hide a current-assessment percentage.
select pg_temp.patch('marriage.current_practical_fit(uuid,uuid)','cities_known is not true or criteria_covered<criteria_total as tentative',
 'cities_known is not true as tentative');
select pg_temp.patch('marriage.current_practical_fit(uuid,uuid)','coalesce(cities_known,false) and criteria_covered=criteria_total and',
 'coalesce(cities_known,false) and');

-- 4 ─ Every compared detail is required at registration (skin tone already has its own check and message).
select pg_temp.patch('marriage.required_onboarding_answers(jsonb)',
 ' and jsonb_typeof(profile->''surveyAnswers'')=''object''',
 ' and (profile#>''{signupConsents,sensitiveProfile}'' is distinct from ''true''::jsonb or (
     coalesce(profile#>>''{marriageBasics,tribalBackground}'','''') in (''tribal'',''non_tribal'')
     and not exists(select 1 from unnest(array[''tribalBackground'',''skinTone'']) k where coalesce(profile->''partnerCriteria''->k->>''mode'','''') not in (''any'',''prefer'',''require''))))
 and (profile->>''gender'' is distinct from ''woman'' or not exists(select 1 from unnest(array[''dressStyle'',''dressFlexibility'']) k
     where btrim(coalesce(profile->''marriageBasics''->>k,'''')) in ('''',''prefer_not_to_say'')))
 and (profile->>''gender'' is distinct from ''man'' or not exists(select 1 from unnest(array[''dressStyle'',''dressFlexibility'']) k
     where coalesce(profile->''partnerCriteria''->k->>''mode'','''') not in (''any'',''prefer'',''require'')))
 and jsonb_typeof(profile->''surveyAnswers'')=''object''');

-- 5 ─ Specific messages before the combined check.
select pg_temp.patch('marriage.apply_profile_before_onboarding_consent(jsonb)',' if jsonb_array_length(choices)>3 or jsonb_array_length(priorities)>2',
 ' if exists(select 1 from jsonb_each(answers) v where jsonb_typeof(v.value)<>''string'' or not exists(
     select 1 from marriage.question_options o where o.question_code=v.key and o.code=answers->>v.key)) then
   raise exception ''إحدى إجابات التوافق لم تعد متاحة. حدّث التطبيق ثم اختر إجابتك من جديد.'' using errcode=''22023'';
 end if;
 if jsonb_array_length(priorities)>2 or exists(select 1 from jsonb_array_elements(priorities) c group by c having count(*)>1)
   or exists(select 1 from jsonb_array_elements_text(priorities) c(id) where not exists(select 1 from marriage.fit_categories cat where cat.code=c.id)) then
   raise exception ''اختر أولويتين على الأكثر من القائمة.'' using errcode=''22023'';
 end if;
 if jsonb_array_length(choices)>3 or jsonb_array_length(priorities)>2');
select pg_temp.patch('marriage.apply_profile_before_onboarding_consent(jsonb)','raise exception ''Invalid v4 preference''',
 'raise exception ''إحدى إجابات التوافق لم تعد متاحة. حدّث التطبيق ثم اختر إجابتك من جديد.''');

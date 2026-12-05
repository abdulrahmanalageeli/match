-- Hobbies in the member's own words: one to eight short entries, stored with the other public
-- life details (member_basics.life_plans), required at registration like every other detail,
-- and accepted from Luna's capture of what the member said.
create or replace function pg_temp.patch(target regprocedure,find text,replacement text) returns void language plpgsql as $$
declare body text:=pg_get_functiondef(target);
begin
 if strpos(body,find)=0 then raise exception '% changed: % not found',target,find; end if;
 execute replace(body,find,replacement);
end $$;

create or replace function marriage.hobbies_valid(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
 select case when jsonb_typeof(v) is distinct from 'array' then false
  when jsonb_array_length(v) not between 1 and 8 then false
  when exists(select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) is distinct from 'string') then false
  else not exists(select 1 from jsonb_array_elements_text(v) e(t) where t is distinct from btrim(regexp_replace(t,'\s+',' ','g'))
    or length(t) not between 2 and 30 or t ~* '(https?://|www[.]|@|[0-9٠-٩]{5,})')
   and (select count(distinct lower(t)) from jsonb_array_elements_text(v) e(t))=jsonb_array_length(v) end
$$;
revoke all on function marriage.hobbies_valid(jsonb) from public;

-- Stored and validated with the other public life details.
select pg_temp.patch('marriage.public_plans_valid(jsonb)',
 'if jsonb_typeof(v) is distinct from ''string'' then return false; end if;',
 'if k<>''hobbies'' and jsonb_typeof(v) is distinct from ''string'' then return false; end if;');
select pg_temp.patch('marriage.public_plans_valid(jsonb)',
 'when ''mahrRange'' then',
 'when ''hobbies'' then if not marriage.hobbies_valid(v) then return false; end if;
   when ''mahrRange'' then');
select pg_temp.patch('marriage.normalize_marriage_extras_v1(jsonb,jsonb,jsonb,text)',
 '''expenseSharing'',''mahrRange''];', '''expenseSharing'',''mahrRange'',''hobbies''];');
select pg_temp.patch('marriage.apply_profile_before_onboarding_consent(jsonb)',
 'key in(''originCity'',''weddingStyle'',''childrenTiming'',''housingPlan'',''expenseSharing'',''mahrRange'')',
 'key in(''originCity'',''weddingStyle'',''childrenTiming'',''housingPlan'',''expenseSharing'',''mahrRange'',''hobbies'')');

-- Luna may capture hobbies from the member's own words.
select pg_temp.patch('marriage.interview_profile_values_valid(jsonb)',
 'begin',
 'begin
 if item->>''fieldId''=''marriageBasics.hobbies'' then
  return item->''mode''=''null''::jsonb and item->''exclude''=''false''::jsonb and marriage.hobbies_valid(item->''values'');
 end if;');

-- Required at registration, like every other detail.
select pg_temp.patch('marriage.required_onboarding_answers(jsonb)',
 'and jsonb_array_length(profile#>''{marriageBasics,spokenLanguages}'')>0',
 'and jsonb_array_length(profile#>''{marriageBasics,spokenLanguages}'')>0
 and marriage.hobbies_valid(profile#>''{marriageBasics,hobbies}'')');

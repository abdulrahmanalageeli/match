-- Family-managed profiles: a relative registers and manages the profile of an adult
-- family member. The profile, its answers and every decision belong to that person;
-- the relative is only named on the public card («حساب عائلي · بإدارة والدته»).
-- The relation is chosen once, with an explicit attestation, at the first submission.
create table marriage.member_family_managers (
  member_id uuid primary key references marriage.members(id) on delete cascade,
  relation text not null check (relation in ('father','mother','brother','sister','relative')),
  attestation_version text not null check (attestation_version = 'family-managed-v1'),
  attested_at timestamptz not null default now()
);
alter table marriage.member_family_managers enable row level security;
revoke all on marriage.member_family_managers from public, anon, authenticated, service_role;

-- The relative as written after «بإدارة» and «التواصل مع», with the profile owner's pronoun.
-- The app's familyManagerLabel() writes the same words for the owner's own preview.
create function marriage.family_manager_label(relation text, gender text) returns text
language sql immutable set search_path = '' as $$
  select case relation
    when 'father' then case when gender = 'woman' then 'والدها' else 'والده' end
    when 'mother' then case when gender = 'woman' then 'والدتها' else 'والدته' end
    when 'brother' then case when gender = 'woman' then 'أخيها' else 'أخيه' end
    when 'sister' then case when gender = 'woman' then 'أختها' else 'أخته' end
    when 'relative' then case when gender = 'woman' then 'أحد أقاربها' else 'أحد أقاربه' end
  end
$$;
revoke all on function marriage.family_manager_label(text, text) from public, anon, authenticated, service_role;

-- The owner's saved profile carries the relation, so the app restores family wording.
alter function marriage.profile_json(uuid) rename to profile_json_before_family_manager;
create function marriage.profile_json(target uuid) returns jsonb language sql stable set search_path = '' as $$
  select marriage.profile_json_before_family_manager(target) || coalesce((
    select jsonb_build_object('familyRelation', f.relation)
    from marriage.member_family_managers f where f.member_id = target), '{}'::jsonb)
$$;
revoke all on function marriage.profile_json(uuid), marriage.profile_json_before_family_manager(uuid)
  from public, anon, authenticated, service_role;

-- Every public card projection passes through member_card, including approved snapshots
-- and historic notifications. Redacted placeholders (no age) and withheld cards stay as they are.
alter function marriage.member_card(uuid, uuid) rename to member_card_before_family_manager;
create function marriage.member_card(viewer uuid, subject uuid) returns jsonb
language sql stable set search_path = '' as $$
  select case when coalesce(nullif(card->>'age', '')::integer, 0) >= 18 then card || coalesce((
      select jsonb_build_object('familyManager', marriage.family_manager_label(f.relation, p.gender))
      from marriage.member_family_managers f join marriage.profiles p on p.member_id = f.member_id
      where f.member_id = subject), '{}'::jsonb)
    else card end
  from (select marriage.member_card_before_family_manager(viewer, subject) card) projected
$$;
revoke all on function marriage.member_card(uuid, uuid), marriage.member_card_before_family_manager(uuid, uuid)
  from public, anon, authenticated;

-- A person is registered by a relative only with a human check before admission.
alter function marriage.registration_review_reasons(uuid) rename to registration_review_reasons_before_family_manager;
create function marriage.registration_review_reasons(target uuid) returns text[]
language sql stable set search_path = '' as $$
  select marriage.registration_review_reasons_before_family_manager(target) ||
    case when exists (select 1 from marriage.member_family_managers where member_id = target)
      then array['family_managed'] else array[]::text[] end
$$;
revoke all on function marriage.registration_review_reasons(uuid), marriage.registration_review_reasons_before_family_manager(uuid)
  from public, anon, authenticated, service_role;

alter function marriage.apply_profile(jsonb) rename to apply_profile_before_family_manager;
revoke all on function marriage.apply_profile_before_family_manager(jsonb) from public, anon, authenticated, service_role;
create function marriage.apply_profile(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := marriage.require_member();
  existing text;
  relation text;
begin
  perform 1 from marriage.members where id = me for update;
  select f.relation into existing from marriage.member_family_managers f where f.member_id = me;
  if payload ? 'familyRelation' and payload->'familyRelation' <> 'null'::jsonb then
    if jsonb_typeof(payload->'familyRelation') <> 'string'
      or payload->>'familyRelation' not in ('father','mother','brother','sister','relative') then
      raise exception 'اختر صلة القرابة لإكمال الحساب العائلي.' using errcode = '22023';
    end if;
    relation := payload->>'familyRelation';
    if existing is null then
      -- A personal account is never turned into a family-managed one afterwards.
      if exists (select 1 from marriage.profiles where member_id = me) then
        raise exception 'لا يمكن تحويل حساب شخصي إلى حساب عائلي. تواصل مع الدعم.' using errcode = '22023';
      end if;
      if payload->>'familyAttestation' is distinct from 'family-managed-v1' then
        raise exception 'أكّد أنك تسجّل بعلم صاحب الملف وموافقته.' using errcode = '22023';
      end if;
      insert into marriage.member_family_managers(member_id, relation, attestation_version)
        values (me, relation, 'family-managed-v1');
    elsif existing <> relation then
      raise exception 'لا يمكن تغيير صلة القرابة بعد التسجيل. تواصل مع الدعم.' using errcode = '22023';
    end if;
  end if;
  -- The relation row precedes the existing chain so its admission decision sees it;
  -- any failure below rolls the row back with the rest of the submission.
  return marriage.apply_profile_before_family_manager(payload - 'familyRelation' - 'familyAttestation' - 'familyManaged');
end $$;
revoke all on function marriage.apply_profile(jsonb) from public, anon, authenticated, service_role;
grant execute on function marriage.apply_profile(jsonb) to authenticated;

-- Saved onboarding drafts keep the relative's choice between sessions and devices.
do $$declare definition text; allowlist text := '''publicAvatar'',''appearanceVersion'',''beena'',''membershipReadiness'')';
  gate text := ' if exists(select 1 from jsonb_object_keys(answers) k where k not in(';
begin
  definition := pg_get_functiondef('marriage.onboarding_draft(text,jsonb)'::regprocedure);
  if strpos(definition, allowlist) = 0 or strpos(definition, gate) = 0 then raise exception 'Draft allowlist changed'; end if;
  definition := replace(definition, allowlist,
    '''publicAvatar'',''appearanceVersion'',''beena'',''membershipReadiness'',''familyManaged'',''familyRelation'',''familyAttestation'')');
  execute replace(definition, gate,
    ' if (answers ? ''familyManaged'' and jsonb_typeof(answers->''familyManaged'') <> ''boolean'')
  or (answers ? ''familyRelation'' and coalesce(answers->>''familyRelation'','''') not in (''father'',''mother'',''brother'',''sister'',''relative''))
  or (answers ? ''familyAttestation'' and answers->>''familyAttestation'' is distinct from ''family-managed-v1'') then
  raise exception ''بيانات الحساب العائلي في المسودة غير صالحة.'' using errcode=''22023'';
 end if;
' || gate);
end $$;

-- The app offers the family path only where this migration is present, so an older
-- database never receives a draft or application it would reject.
alter function marriage.member_state(uuid) rename to member_state_before_family_manager;
create function marriage.member_state(target uuid) returns jsonb
language sql stable set search_path = '' as $$
  select case when state ? 'user' then jsonb_set(state, '{user,familyRegistration}', 'true'::jsonb) else state end
  from (select marriage.member_state_before_family_manager(target) state) account
$$;
revoke all on function marriage.member_state(uuid), marriage.member_state_before_family_manager(uuid)
  from public, anon, authenticated, service_role;

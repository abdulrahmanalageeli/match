-- Registration screening: a private record that helps staff triage applications.
-- Members never read it, and nothing here approves or rejects anyone. One finding always
-- waits for a human check: contact details written into public profile text.

-- The member's agreement that what they enter in registration is recorded for reviewing the
-- application, auditing and improving Wudayn. Interview-based screening runs only with it.
create table marriage.registration_record_consents (
  member_id uuid primary key references marriage.members(id) on delete cascade,
  version text not null check (version = 'registration-record-v1'),
  accepted_at timestamptz not null default now()
);
alter table marriage.registration_record_consents enable row level security;
revoke all on marriage.registration_record_consents from public, anon, authenticated, service_role;

create table marriage.registration_screenings (
  member_id uuid primary key references marriage.members(id) on delete cascade,
  -- Interaction counts reported by the member's own device. Indications only, never proof.
  client jsonb not null default '{}'::jsonb check (jsonb_typeof(client) = 'object'),
  -- Computed on the server from the saved application.
  signals jsonb not null default '{}'::jsonb check (jsonb_typeof(signals) = 'object'),
  -- The interview rubric written by the screening worker, with the member's own words as evidence.
  rubric jsonb,
  rubric_model text,
  rubric_at timestamptz,
  rubric_ticket uuid,
  rubric_claimed_at timestamptz,
  rubric_attempts integer not null default 0,
  computed_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table marriage.registration_screenings enable row level security;
revoke all on marriage.registration_screenings from public, anon, authenticated, service_role;

-- Exact-match fingerprints of longer public texts, to notice a profile copied word for word.
create table marriage.profile_text_fingerprints (
  member_id uuid not null references marriage.members(id) on delete cascade,
  field text not null,
  fingerprint text not null,
  primary key (member_id, field)
);
create index profile_text_fingerprints_match on marriage.profile_text_fingerprints(fingerprint);
alter table marriage.profile_text_fingerprints enable row level security;
revoke all on marriage.profile_text_fingerprints from public, anon, authenticated, service_role;

-- Lower case, Latin digits, one spelling of alef/yaa/taa marbuta, no diacritics or tatweel.
create function marriage.screening_plain(value text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(
    translate(lower(coalesce(value, '')), 'أإآٱىة٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', 'اااايه01234567890123456789'),
    '[ً-ٰٟـ]', '', 'g')
$$;

-- Short texts («شريك متفاهم») match by chance, so only longer ones get a fingerprint.
create function marriage.screening_fingerprint(value text) returns text
language sql immutable set search_path = '' as $$
  select case when length(plain) >= 40 then md5(plain) end
  from (select regexp_replace(marriage.screening_plain(value), '[[:space:][:punct:]،؛؟«»…–—]+', '', 'g') plain) text
$$;

-- The kind of contact detail found in a text, or null. Nine or more digits however they are
-- spaced; links and e-mail; @handles; a named platform; «كلمني على…».
create function marriage.screening_contact(value text) returns text
language sql immutable set search_path = '' as $$
  select case
    when plain ~ '[0-9]([ ._()+-]*[0-9]){8,}' then 'number'
    when plain ~ '(https?://|www\.|[a-z0-9._-]+@[a-z0-9-]+\.[a-z]{2,})' then 'link'
    when plain ~ '(^|[^a-z0-9_.])@[a-z0-9_.]{3,}' then 'handle'
    when plain ~ '(سناب|انستا|انستقرام|انستغرام|تلقرام|تليجرام|تلغرام|واتس|وتساب|تيك ?توك|تويتر|فيس ?بوك|ديسكورد|يوزري|اليوزر|\m(snap|snapchat|insta|instagram|ig|telegram|whats ?app|whats|tiktok|twitter|facebook|discord)\M)' then 'platform'
    when plain ~ '(كلمني|كلميني|راسلني|راسليني|تواصل معي|تواصلي معي|ضيفني|ضيفيني|اضفني|اضيفيني|دق علي|دقي علي|ارسل لي|ارسلي لي) ?(علي|في|خاص|واتس|رقم)' then 'invitation'
  end
  from (select marriage.screening_plain(value) plain) text
$$;

-- Why a name does not look like a person's name, or null.
create function marriage.screening_name_issue(value text) returns text
language sql immutable set search_path = '' as $$
  select case
    when plain = '' then null
    when plain ~ '(test|demo|asdf|qwer|fake|admin|تجربه|تجريب|اختبار|تست|مجهول|بدون اسم)' then 'placeholder'
    when plain ~ '[0-9]' then 'digits'
    when plain ~ '(.)\1{3,}' then 'repeated'
    when plain ~ '[^a-zء-يٮ-ۓ ''.-]' then 'symbols'
    when length(regexp_replace(plain, '[^a-zء-يٮ-ۓ]', '', 'g')) < 2 then 'too_short'
  end
  from (select btrim(marriage.screening_plain(value)) plain) text
$$;

create function marriage.screening_throwaway_email(email text) returns boolean
language sql immutable set search_path = '' as $$
  select split_part(lower(coalesce(email, '')), '@', 2) = any (array[
    'mailinator.com','guerrillamail.com','guerrillamail.net','guerrillamailblock.com','sharklasers.com','grr.la','pokemail.net','spam4.me',
    '10minutemail.com','10minutemail.net','tempmail.com','temp-mail.org','temp-mail.io','tempmailo.com','tmpmail.org','tmpmail.net',
    'throwawaymail.com','yopmail.com','yopmail.fr','trashmail.com','getnada.com','nada.email','dispostable.com','maildrop.cc',
    'fakeinbox.com','fakemail.net','emailfake.com','mohmal.com','emailondeck.com','mintemail.com','moakt.com','mailnesia.com',
    'mytemp.email','burnermail.io','discard.email','tempr.email','mail.tm','inboxkitten.com','tempinbox.com','mailcatch.com',
    '1secmail.com','1secmail.org','1secmail.net','harakirimail.com','luxusmail.org'])
$$;

-- Only known counters from the device are kept, as whole numbers in a sane range.
create function marriage.screening_client(input jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, floor((input->>key)::numeric)), '{}'::jsonb)
  from unnest(array['ageEdits','statusEdits','criteriaCards','criteriaFast','cards','cardsFast','cardsMedianMs','pastes','largestPaste','activeSeconds']) key
  where case when jsonb_typeof(input) = 'object' and jsonb_typeof(input->key) = 'number' then (input->>key)::numeric end between 0 and 10000000
$$;

create function marriage.profile_public_texts(profile jsonb) returns table(field text, body text)
language sql immutable set search_path = '' as $$
  select key, profile->>key from unnest(array['bio','lookingFor','lifeTogether','valuesStatement','marriageIntent']) key
  where nullif(btrim(profile->>key), '') is not null
$$;

create function marriage.profile_contact_details(target uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from marriage.profile_public_texts(marriage.profile_json(target)) t
    where marriage.screening_contact(t.body) is not null)
$$;

-- Recomputed whenever the application or profile is saved. It only writes screening rows.
create function marriage.compute_registration_screening(target uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
  profile jsonb := marriage.profile_json(target);
  readiness jsonb;
  answers jsonb;
  straight jsonb := 'null'::jsonb;
  result jsonb;
begin
  if profile is null then return null; end if;
  delete from marriage.profile_text_fingerprints where member_id = target;
  insert into marriage.profile_text_fingerprints(member_id, field, fingerprint)
    select target, t.field, marriage.screening_fingerprint(t.body) from marriage.profile_public_texts(profile) t
    where marriage.screening_fingerprint(t.body) is not null;
  select r.response into readiness from marriage.membership_readiness_receipts r where r.member_id = target;
  -- The same answer on every personality statement.
  answers := profile->'personalityAnswers';
  if jsonb_typeof(answers) = 'object' then
    select to_jsonb(max(code)) into straight from (select value #>> '{}' code from jsonb_each(answers)) codes
      having count(*) >= 10 and count(distinct code) = 1;
  end if;
  result := jsonb_build_object(
    'basics', jsonb_build_object(
      'name', coalesce((select coalesce(marriage.screening_name_issue(n.first_name), marriage.screening_name_issue(n.last_name))
          from marriage.member_private_names n where n.member_id = target),
        marriage.screening_name_issue(profile->>'displayName')),
      'throwawayEmail', coalesce((select marriage.screening_throwaway_email(u.email) from auth.users u where u.id = target), false),
      'linkedAccount', marriage.repeat_registration(target)),
    'criteria', jsonb_build_object(
      'required', (select count(*) from jsonb_each(case when jsonb_typeof(profile->'partnerCriteria') = 'object' then profile->'partnerCriteria' else '{}'::jsonb end) c
        where c.value->>'mode' = 'require'),
      'sameAnswer', coalesce(straight, 'null'::jsonb)),
    'readiness', jsonb_build_object(
      'nextStep', readiness->>'nextStep', 'family', readiness->>'family',
      'timeline', profile #>> '{marriageBasics,marriageTimeline}',
      'writtenNextStep', exists (select 1 from marriage.interview_sessions s where s.owner_key = 'member:' || target::text and (
          exists (select 1 from jsonb_array_elements(case when jsonb_typeof(s.document->'statements') = 'array' then s.document->'statements' else '[]'::jsonb end) note
            where note->>'topic' = 'nextStep' and note->>'subject' = 'intent')
          or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(s.document->'readiness') = 'array' then s.document->'readiness' else '[]'::jsonb end) note
            where note->>'id' = 'nextStep')))),
    'writing', jsonb_build_object(
      'contact', coalesce((select jsonb_agg(jsonb_build_object('field', t.field, 'kind', marriage.screening_contact(t.body)))
        from marriage.profile_public_texts(profile) t where marriage.screening_contact(t.body) is not null), '[]'::jsonb),
      'copied', coalesce((select jsonb_agg(distinct mine.field) from marriage.profile_text_fingerprints mine
        where mine.member_id = target and exists (select 1 from marriage.profile_text_fingerprints other
          where other.fingerprint = mine.fingerprint and other.member_id <> target)), '[]'::jsonb)));
  insert into marriage.registration_screenings(member_id, signals, computed_at) values (target, result, now())
    on conflict (member_id) do update set signals = excluded.signals, computed_at = now(), updated_at = now();
  return result;
end $$;
revoke all on function marriage.compute_registration_screening(uuid), marriage.profile_contact_details(uuid), marriage.profile_public_texts(jsonb),
  marriage.screening_plain(text), marriage.screening_fingerprint(text), marriage.screening_contact(text), marriage.screening_name_issue(text),
  marriage.screening_throwaway_email(text), marriage.screening_client(jsonb) from public, anon, authenticated, service_role;

-- Contact details in public text always wait for a person to look.
alter function marriage.registration_review_reasons(uuid) rename to registration_review_reasons_before_screening;
create function marriage.registration_review_reasons(target uuid) returns text[]
language sql stable set search_path = '' as $$
  select marriage.registration_review_reasons_before_screening(target) ||
    case when marriage.profile_contact_details(target) then array['profile_contact_details'] else array[]::text[] end
$$;
revoke all on function marriage.registration_review_reasons(uuid), marriage.registration_review_reasons_before_screening(uuid)
  from public, anon, authenticated, service_role;

-- A submission may carry the record agreement and the device's counters. Older apps send
-- neither and keep working. Screening never blocks or fails a save.
alter function marriage.apply_profile(jsonb) rename to apply_profile_before_screening;
revoke all on function marriage.apply_profile_before_screening(jsonb) from public, anon, authenticated, service_role;
create function marriage.apply_profile(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := marriage.require_member();
  noted jsonb := payload->'_registrationRecord';
  result jsonb;
begin
  if payload ? '_registrationRecord' and (jsonb_typeof(noted) <> 'object'
      or noted->>'agreement' is distinct from 'registration-record-v1') then
    raise exception 'أكّد موافقتك على حفظ بيانات طلبك لإكمال التسجيل.' using errcode = '22023';
  end if;
  result := marriage.apply_profile_before_screening(payload - '_registrationRecord');
  if noted is not null then
    insert into marriage.registration_record_consents(member_id, version) values (me, 'registration-record-v1')
      on conflict (member_id) do nothing;
    insert into marriage.registration_screenings(member_id, client) values (me, marriage.screening_client(noted->'signals'))
      on conflict (member_id) do update set client = excluded.client, updated_at = now();
  end if;
  begin
    perform marriage.compute_registration_screening(me);
  exception when others then
    -- The application is already saved; a screening problem is never the member's problem.
    null;
  end;
  return result;
end $$;
revoke all on function marriage.apply_profile(jsonb) from public, anon, authenticated, service_role;
grant execute on function marriage.apply_profile(jsonb) to authenticated;

-- The app shows the record agreement only where this migration is present.
alter function marriage.member_state(uuid) rename to member_state_before_screening;
create function marriage.member_state(target uuid) returns jsonb
language sql stable set search_path = '' as $$
  select case when state ? 'user' then jsonb_set(state, '{user,registrationRecord}', 'true'::jsonb) else state end
  from (select marriage.member_state_before_screening(target) state) account
$$;
revoke all on function marriage.member_state(uuid), marriage.member_state_before_screening(uuid)
  from public, anon, authenticated, service_role;

-- Staff read one applicant's screening. The interview rubric is returned only with the member's agreement.
create function marriage.admin_registration_screening(target uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  staff marriage.staff_accounts := marriage.require_staff(array['owner','reviewer']);
  screening marriage.registration_screenings;
  agreed timestamptz;
begin
  if not exists (select 1 from marriage.profiles where member_id = target) then return null; end if;
  select * into screening from marriage.registration_screenings where member_id = target;
  if not found or screening.computed_at is null then
    perform marriage.compute_registration_screening(target);
    select * into screening from marriage.registration_screenings where member_id = target;
  end if;
  select accepted_at into agreed from marriage.registration_record_consents where member_id = target;
  insert into marriage.staff_audit(actor_id, actor_name, actor_role, action, target_type, target_id, reason)
    values (staff.user_id, staff.display_name, staff.role, 'registration_screening_viewed', 'member', target, 'Registration screening signals');
  return jsonb_build_object('agreedAt', agreed, 'computedAt', screening.computed_at,
    'client', case when agreed is not null then screening.client else '{}'::jsonb end, 'signals', screening.signals,
    'rubric', case when agreed is not null then screening.rubric end, 'rubricAt', case when agreed is not null then screening.rubric_at end);
end $$;
create function public.marriage_admin_registration_screening(member_id uuid) returns jsonb
language sql security invoker set search_path = '' as $$ select marriage.admin_registration_screening($1) $$;
revoke all on function marriage.admin_registration_screening(uuid), public.marriage_admin_registration_screening(uuid)
  from public, anon, authenticated, service_role;
grant execute on function marriage.admin_registration_screening(uuid), public.marriage_admin_registration_screening(uuid) to authenticated;

-- The trusted screening worker reads one agreed, finished interview at a time and stores the rubric.
create function marriage.registration_screening_worker(command text, ticket uuid, model_version text default null, result jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  screening marriage.registration_screenings;
  session marriage.interview_sessions;
  profile jsonb;
  dimension text;
begin
  if ticket is null then raise exception 'ticket required' using errcode = '22023'; end if;
  if command = 'claim' then
    select s.* into screening from marriage.registration_screenings s
      join marriage.registration_record_consents c on c.member_id = s.member_id
      join marriage.members m on m.id = s.member_id and not m.suspended and m.review_status in ('pending','approved')
      where s.rubric_at is null and s.rubric_attempts < 3
        and (s.rubric_claimed_at is null or s.rubric_claimed_at < now() - interval '10 minutes')
        and exists (select 1 from marriage.interview_sessions i where i.owner_key = 'member:' || s.member_id::text
          and i.expires_at > now() and i.document->>'status' = 'confirmed')
      order by s.updated_at limit 1 for update of s skip locked;
    if not found then return null; end if;
    update marriage.registration_screenings set rubric_ticket = ticket, rubric_claimed_at = now(), rubric_attempts = rubric_attempts + 1
      where member_id = screening.member_id;
    select * into session from marriage.interview_sessions i where i.owner_key = 'member:' || screening.member_id::text;
    profile := marriage.profile_json(screening.member_id);
    return jsonb_build_object(
      'turns', coalesce((select jsonb_agg(jsonb_build_object('question', turn->>'question', 'answer', turn->>'answer') order by ordinal)
        from jsonb_array_elements(session.document->'turns') with ordinality as t(turn, ordinal)
        where turn->'skipped' is distinct from 'true'::jsonb and nullif(btrim(turn->>'answer'), '') is not null), '[]'::jsonb),
      'form', jsonb_build_object('gender', profile->>'gender', 'maritalStatus', profile #>> '{marriageBasics,maritalStatus}',
        'timeline', profile #>> '{marriageBasics,marriageTimeline}', 'familyPreference', profile->>'familyPreference',
        'readiness', screening.signals->'readiness',
        'requiredCriteria', coalesce((select jsonb_agg(c.key) from jsonb_each(case when jsonb_typeof(profile->'partnerCriteria') = 'object'
          then profile->'partnerCriteria' else '{}'::jsonb end) c where c.value->>'mode' = 'require'), '[]'::jsonb)));
  elsif command = 'finish' then
    if model_version is null or model_version !~ '^[A-Za-z0-9_.:-]{1,80}$' or jsonb_typeof(result) <> 'object'
        or pg_column_size(result) > 12000 or jsonb_typeof(result->'redFlags') is distinct from 'array' then
      raise exception 'invalid rubric' using errcode = '22023';
    end if;
    foreach dimension in array array['intent','concreteness','consistency','effort'] loop
      if coalesce(result #>> array[dimension, 'rating'], '') not in ('strong','mixed','weak','unclear')
          or jsonb_typeof(result #> array[dimension, 'quotes']) is distinct from 'array' then
        raise exception 'invalid rubric' using errcode = '22023';
      end if;
    end loop;
    update marriage.registration_screenings set rubric = result, rubric_model = model_version, rubric_at = now(),
      rubric_ticket = null, rubric_claimed_at = null, updated_at = now() where rubric_ticket = ticket;
    return jsonb_build_object('stored', found);
  elsif command = 'release' then
    update marriage.registration_screenings set rubric_ticket = null, rubric_claimed_at = null where rubric_ticket = ticket;
    return jsonb_build_object('released', found);
  end if;
  raise exception 'unknown command' using errcode = '22023';
end $$;
create function public.marriage_registration_screening_worker(command text, ticket uuid, model_version text default null, result jsonb default null)
returns jsonb language sql security invoker set search_path = '' as $$ select marriage.registration_screening_worker($1, $2, $3, $4) $$;
revoke all on function marriage.registration_screening_worker(text, uuid, text, jsonb), public.marriage_registration_screening_worker(text, uuid, text, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function marriage.registration_screening_worker(text, uuid, text, jsonb), public.marriage_registration_screening_worker(text, uuid, text, jsonb) to service_role;

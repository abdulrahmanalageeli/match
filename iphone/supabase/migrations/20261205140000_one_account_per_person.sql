-- One account per person, and a hold that the member can see.
--
-- * A phone number opens one account. The SMS step refuses a number already on another account
--   (suspended accounts included), and a unique index makes that hold under any race.
-- * Each sign-up keeps its network digest and country, and each application may carry a
--   perceptual digest of its photo. Neither is shown to members.
-- * The screening adds identity links (shared device, same name and birth date, same photo,
--   network bursts), total registration time and, after approval, early chat conduct.
-- * marriage.screening_hold_reasons decides when an application waits for a person: any link to
--   another account, a red flag quoted from the interview, or three independent warning signs.
--   Such an application never approves itself; the member is told it was flagged for review.

-- 1. One phone number, one account.
create unique index signup_phone_verifications_phone on marriage.signup_phone_verifications(phone);

alter table marriage.signup_sms_challenges
  add column network_hash text check (network_hash ~ '^[a-f0-9]{64}$'),
  add column country text check (country ~ '^[A-Z]{2}$');

alter function public.marriage_signup_sms(text, jsonb) set schema marriage;
alter function marriage.marriage_signup_sms(text, jsonb) rename to signup_sms_before_identity;
revoke all on function marriage.signup_sms_before_identity(text, jsonb) from public, anon, authenticated, service_role;
create function public.marriage_signup_sms(action text, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  -- The account that already owns the number may confirm it again (changing phones in support).
  if action = 'start' and exists (
    select 1 from marriage.signup_phone_verifications v join auth.users u on u.id = v.user_id
    where v.phone = payload->>'phone' and lower(u.email) is distinct from lower(btrim(payload->>'email'))
  ) then
    raise exception 'phone_in_use' using errcode = '23505';
  end if;
  result := marriage.signup_sms_before_identity(action, payload);
  if action = 'start' then
    update marriage.signup_sms_challenges
      set network_hash = case when payload->>'networkHash' ~ '^[a-f0-9]{64}$' then payload->>'networkHash' end,
          country = case when upper(coalesce(payload->>'country', '')) ~ '^[A-Z]{2}$' then upper(payload->>'country') end
      where proof_hash = payload->>'proofHash';
  end if;
  return result;
end $$;
revoke all on function public.marriage_signup_sms(text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.marriage_signup_sms(text, jsonb) to service_role;

-- 2. Where each account signed up from: a keyed digest of the network and a country code only.
create table marriage.registration_networks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  network_hash text check (network_hash ~ '^[a-f0-9]{64}$'),
  country text check (country ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now()
);
create index registration_networks_hash on marriage.registration_networks(network_hash, created_at);
alter table marriage.registration_networks enable row level security;
revoke all on marriage.registration_networks from public, anon, authenticated, service_role;

-- Both sign-up paths (email and Apple/Google) bind the verified phone here.
create function marriage.bind_registration_network() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c marriage.signup_sms_challenges;
begin
  select * into c from marriage.signup_sms_challenges
    where phone = new.phone and status = 'used' order by verified_at desc nulls last, created_at desc limit 1;
  if c.proof_hash is not null then
    insert into marriage.registration_networks(user_id, network_hash, country) values (new.user_id, c.network_hash, c.country)
      on conflict (user_id) do update set network_hash = excluded.network_hash, country = excluded.country;
  end if;
  return new;
end $$;
revoke all on function marriage.bind_registration_network() from public, anon, authenticated, service_role;
create trigger bind_registration_network after insert or update of phone on marriage.signup_phone_verifications
  for each row execute function marriage.bind_registration_network();

-- 3. A 64-bit difference hash of the application photo, computed on the device from the photo
--    before any blur. Compared by Hamming distance; never shown and never used for matching.
create table marriage.registration_photo_hashes (
  member_id uuid primary key references marriage.members(id) on delete cascade,
  hash bit(64) not null,
  updated_at timestamptz not null default now()
);
alter table marriage.registration_photo_hashes enable row level security;
revoke all on marriage.registration_photo_hashes from public, anon, authenticated, service_role;

alter table marriage.registration_screenings add column registration_seconds integer check (registration_seconds >= 0);

-- 4. Store the photo digest, the device counters and the total time before the application is
--    decided, so the decision sees them. Older apps send none of it and are not affected.
alter function marriage.apply_profile(jsonb) rename to apply_profile_before_identity;
revoke all on function marriage.apply_profile_before_identity(jsonb) from public, anon, authenticated, service_role;
create function marriage.apply_profile(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := marriage.require_member();
  noted jsonb := payload->'_registrationRecord';
  digest text := lower(coalesce(payload->'_registrationRecord'->>'photoHash', ''));
begin
  if jsonb_typeof(noted) = 'object' and noted->>'agreement' = 'registration-record-v1' then
    insert into marriage.registration_screenings(member_id, client) values (me, marriage.screening_client(noted->'signals'))
      on conflict (member_id) do update set client = excluded.client;
    if digest ~ '^[0-9a-f]{16}$' then
      insert into marriage.registration_photo_hashes(member_id, hash) values (me, ('x' || digest)::bit(64))
        on conflict (member_id) do update set hash = excluded.hash, updated_at = now();
    end if;
  end if;
  -- Account creation to the first application: the whole registration, interview included.
  insert into marriage.registration_screenings(member_id, registration_seconds)
    select me, greatest(0, extract(epoch from now() - u.created_at))::integer from auth.users u where u.id = me
    on conflict (member_id) do update set registration_seconds = coalesce(marriage.registration_screenings.registration_seconds, excluded.registration_seconds);
  return marriage.apply_profile_before_identity(payload);
end $$;
revoke all on function marriage.apply_profile(jsonb) from public, anon, authenticated, service_role;
grant execute on function marriage.apply_profile(jsonb) to authenticated;

-- 5. Links to other accounts and the total time. Counts only: no other member is named.
create function marriage.screening_identity(target uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'sharedDevice', (select count(distinct b.user_id) from marriage.registration_devices a
      join marriage.registration_devices b on b.device_hash = a.device_hash and b.user_id <> a.user_id where a.user_id = target),
    'samePerson', exists (select 1 from marriage.member_private_names n join marriage.member_birth_dates d on d.member_id = n.member_id
      join marriage.member_private_names o on o.member_id <> n.member_id
        and marriage.screening_plain(btrim(o.first_name)) = marriage.screening_plain(btrim(n.first_name))
        and marriage.screening_plain(btrim(o.last_name)) = marriage.screening_plain(btrim(n.last_name))
      join marriage.member_birth_dates od on od.member_id = o.member_id and od.birth_date = d.birth_date
      where n.member_id = target),
    'photoReused', (select count(*) from marriage.registration_photo_hashes mine join marriage.registration_photo_hashes other
      on other.member_id <> mine.member_id and bit_count(mine.hash # other.hash) <= 6 where mine.member_id = target),
    'networkBurst', (select count(*) from marriage.registration_networks mine join marriage.registration_networks other
      on other.user_id <> mine.user_id and other.network_hash = mine.network_hash
        and abs(extract(epoch from other.created_at - mine.created_at)) <= 86400 where mine.user_id = target),
    'country', (select country from marriage.registration_networks where user_id = target),
    'familyManaged', (select relation from marriage.member_family_managers where member_id = target),
    'registrationSeconds', (select registration_seconds from marriage.registration_screenings where member_id = target))
$$;

alter function marriage.compute_registration_screening(uuid) rename to compute_registration_screening_before_identity;
create function marriage.compute_registration_screening(target uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare result jsonb := marriage.compute_registration_screening_before_identity(target);
begin
  if result is null then return null; end if;
  result := result || jsonb_build_object('identity', marriage.screening_identity(target));
  update marriage.registration_screenings set signals = result where member_id = target;
  return result;
end $$;

-- 6. After approval: the first week of the member's own chat messages, as counts.
create function marriage.screening_conduct(target uuid) returns jsonb
language sql stable set search_path = '' as $$
  with mine as (
    select m.request_id, m.body, m.created_at,
      row_number() over (partition by m.request_id order by m.created_at) as nth
    from marriage.thread_messages m where m.sender_id = target
  ), early as (
    select * from mine where created_at < (select min(created_at) from mine) + interval '7 days'
  ), openers as (
    select regexp_replace(marriage.screening_plain(body), '[[:space:][:punct:]،؛؟«»…–—]+', '', 'g') as plain
    from mine where nth = 1
  )
  select jsonb_build_object(
    'messages', (select count(*) from early),
    'contact', (select count(*) from early where marriage.screening_contact(body) is not null),
    'contactKinds', coalesce((select jsonb_agg(distinct marriage.screening_contact(body)) from early
      where marriage.screening_contact(body) is not null), '[]'::jsonb),
    'repeatedOpener', coalesce((select max(n) from (select count(*) n from openers where length(plain) >= 12 group by plain) g), 0))
$$;

-- 7. When an application waits for a person instead of approving itself.
create function marriage.screening_hold_reasons(target uuid) returns text[]
language plpgsql stable set search_path = '' as $$
declare
  identity jsonb := marriage.screening_identity(target);
  s marriage.registration_screenings;
  profile jsonb := marriage.profile_json(target);
  client jsonb;
  warnings integer := 0;
  reasons text[] := '{}';
begin
  select * into s from marriage.registration_screenings where member_id = target;
  client := coalesce(s.client, '{}'::jsonb);
  if (identity->>'sharedDevice')::int > 0 then reasons := array_append(reasons, 'shared_device'); end if;
  if (identity->>'samePerson')::boolean then reasons := array_append(reasons, 'same_person'); end if;
  if (identity->>'photoReused')::int > 0 then reasons := array_append(reasons, 'photo_reused'); end if;
  if marriage.repeat_registration(target) then reasons := array_append(reasons, 'suspended_link'); end if;
  if jsonb_array_length(coalesce(s.rubric->'redFlags', '[]'::jsonb)) > 0 then reasons := array_append(reasons, 'interview_red_flag'); end if;

  -- Independent warning signs; three together are a pattern, not a detail.
  if coalesce((client->>'cards')::int, 0) >= 8 and (client->>'cardsFast')::numeric / (client->>'cards')::numeric >= 0.6 then warnings := warnings + 1; end if;
  if coalesce((client->>'criteriaCards')::int, 0) >= 4 and (client->>'criteriaFast')::numeric / (client->>'criteriaCards')::numeric >= 0.6 then warnings := warnings + 1; end if;
  if coalesce((client->>'ageEdits')::int, 0) >= 3 then warnings := warnings + 1; end if;
  if coalesce((client->>'statusEdits')::int, 0) >= 3 then warnings := warnings + 1; end if;
  if s.registration_seconds is not null and s.registration_seconds < 360 then warnings := warnings + 1; end if;
  if (identity->>'networkBurst')::int >= 4 then warnings := warnings + 1; end if;
  if coalesce((select marriage.screening_name_issue(n.first_name) is not null or marriage.screening_name_issue(n.last_name) is not null
      from marriage.member_private_names n where n.member_id = target), marriage.screening_name_issue(profile->>'displayName') is not null) then
    warnings := warnings + 1;
  end if;
  if (select marriage.screening_throwaway_email(u.email) from auth.users u where u.id = target) then warnings := warnings + 1; end if;
  if exists (select 1 from marriage.profile_public_texts(profile) t where marriage.screening_gibberish(t.body)) then warnings := warnings + 1; end if;
  if exists (select 1 from marriage.profile_text_fingerprints mine join marriage.profile_text_fingerprints other
      on other.fingerprint = mine.fingerprint and other.member_id <> mine.member_id where mine.member_id = target) then
    warnings := warnings + 1;
  end if;
  if s.signals #>> '{criteria,sameAnswer}' is not null then warnings := warnings + 1; end if;
  if warnings >= 3 then reasons := array_append(reasons, 'warning_pattern'); end if;
  return reasons;
end $$;

alter function marriage.registration_review_reasons(uuid) rename to registration_review_reasons_before_hold;
create function marriage.registration_review_reasons(target uuid) returns text[]
language sql stable set search_path = '' as $$
  select marriage.registration_review_reasons_before_hold(target) ||
    case when cardinality(marriage.screening_hold_reasons(target)) > 0 then array['screening_hold'] else array[]::text[] end
$$;

-- A red flag quoted from the interview can arrive just after an automatic approval. Within the
-- first two days, before any introduction is accepted, that approval returns to review.
alter function marriage.registration_screening_worker(text, uuid, text, jsonb) rename to registration_screening_worker_before_hold;
create function marriage.registration_screening_worker(command text, ticket uuid, model_version text default null, result jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare target uuid; answer jsonb; approved timestamptz;
begin
  if command = 'finish' then select member_id into target from marriage.registration_screenings where rubric_ticket = ticket; end if;
  answer := marriage.registration_screening_worker_before_hold(command, ticket, model_version, result);
  -- A family-managed profile: the rater checks the interview speaks about the member, not the relative.
  if command = 'claim' and answer ? 'form' then
    answer := jsonb_set(answer, '{form,familyRelation}', coalesce((select to_jsonb(f.relation) from marriage.registration_screenings s
      join marriage.member_family_managers f on f.member_id = s.member_id where s.rubric_ticket = ticket), 'null'::jsonb));
  end if;
  if target is not null and jsonb_array_length(coalesce(result->'redFlags', '[]'::jsonb)) > 0 then
    update marriage.application_integrity_receipts r
      set decision = 'manual_review', review_reasons = array(select distinct unnest(coalesce(r.review_reasons, '{}') || array['screening_hold']))
      where r.member_id = target and (r.decision in ('manual_review', 'awaiting_photo')
        or (r.decision = 'automatic' and exists (select 1 from marriage.members m where m.id = target and m.review_status = 'approved'
          and m.joined_at > now() - interval '2 days')
          and not exists (select 1 from marriage.member_requests q where target in (q.requester_id, q.recipient_id) and q.status = 'accepted')));
    if found then
      update marriage.members set review_status = 'pending' where id = target and review_status = 'approved'
        and exists (select 1 from marriage.application_integrity_receipts r where r.member_id = target and 'screening_hold' = any(r.review_reasons));
    end if;
  end if;
  return answer;
end $$;

-- 8. The member sees that the account was flagged and waits for the team.
alter function marriage.member_state(uuid) rename to member_state_before_hold;
create function marriage.member_state(target uuid) returns jsonb
language sql stable set search_path = '' as $$
  select case when state ? 'user' then jsonb_set(state, '{user,screeningHold}', to_jsonb(exists (
    select 1 from marriage.members m join marriage.application_integrity_receipts r on r.member_id = m.id
    where m.id = target and m.review_status = 'pending' and not m.suspended and 'screening_hold' = any(r.review_reasons)))) else state end
  from (select marriage.member_state_before_hold(target) state) account
$$;

-- 9. Staff read the hold reasons and the chat conduct with the rest of the screening.
alter function marriage.admin_registration_screening(uuid) rename to admin_registration_screening_before_identity;
create function marriage.admin_registration_screening(target uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb := marriage.admin_registration_screening_before_identity(target);
begin
  if result is null then return null; end if;
  return result || jsonb_build_object('holdReasons', to_jsonb(marriage.screening_hold_reasons(target)),
    'conduct', marriage.screening_conduct(target));
end $$;

revoke all on function marriage.screening_identity(uuid), marriage.screening_conduct(uuid), marriage.screening_hold_reasons(uuid),
  marriage.compute_registration_screening(uuid), marriage.compute_registration_screening_before_identity(uuid),
  marriage.registration_review_reasons(uuid), marriage.registration_review_reasons_before_hold(uuid),
  marriage.registration_screening_worker(text, uuid, text, jsonb), marriage.registration_screening_worker_before_hold(text, uuid, text, jsonb),
  marriage.member_state(uuid), marriage.member_state_before_hold(uuid),
  marriage.admin_registration_screening(uuid), marriage.admin_registration_screening_before_identity(uuid)
  from public, anon, authenticated, service_role;
grant execute on function marriage.registration_screening_worker(text, uuid, text, jsonb) to service_role;
grant execute on function marriage.admin_registration_screening(uuid) to authenticated;

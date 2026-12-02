-- مسار التعارف as a ladder: each step has its own topics, and the next step opens only when both members
-- say privately that they are ready. Exclusivity is its own private wish, available once the agreement is
-- signed, and required before the family step.
--
-- Privacy: a member's readiness answer and exclusivity wish are never shown to the other member. The other
-- member learns only the outcome, and only when both chose the same: the step (or exclusivity) opens for both
-- at once. Topic ticks are shared inside the introduction, like «تحدثنا عنه».
--
-- Steps map onto the existing stages: التعارف الأول = 0, مناقشة أساسيات الزواج = 1, الأهل = 2. Couples
-- already in a stage keep it. The older propose/accept calls keep working for clients that have not updated.

create table marriage.journey_topics (
  request_id uuid not null references marriage.member_requests(id) on delete cascade,
  member_id uuid not null references marriage.members(id) on delete cascade,
  topic text not null check (topic in (
    'first:values','first:daily','first:work','first:family','first:interests',
    'basics:home','basics:work','basics:children','basics:money','basics:mahr','basics:family','basics:date',
    'family:who','family:first-call','family:visit','family:expectations')),
  created_at timestamptz not null default now(),
  primary key (request_id, member_id, topic)
);

create table marriage.journey_readiness (
  request_id uuid not null references marriage.member_requests(id) on delete cascade,
  member_id uuid not null references marriage.members(id) on delete cascade,
  target_stage smallint not null check (target_stage in (1, 2)),
  answer text not null check (answer in ('ready', 'later', 'not_fit')),
  answered_at timestamptz not null default now(),
  primary key (request_id, member_id)
);

create table marriage.journey_exclusive_wishes (
  request_id uuid not null references marriage.member_requests(id) on delete cascade,
  member_id uuid not null references marriage.members(id) on delete cascade,
  wished_at timestamptz not null default now(),
  primary key (request_id, member_id)
);

alter table marriage.journey_topics enable row level security;
alter table marriage.journey_readiness enable row level security;
alter table marriage.journey_exclusive_wishes enable row level security;
revoke all on marriage.journey_topics, marriage.journey_readiness, marriage.journey_exclusive_wishes from public, anon, authenticated;

-- Which stage a topic belongs to; unknown topics have none. Keep in step with the table's list.
create function marriage.journey_topic_stage(topic text) returns integer language sql immutable set search_path='' as $$
  select case when topic in ('first:values','first:daily','first:work','first:family','first:interests') then 0
    when topic in ('basics:home','basics:work','basics:children','basics:money','basics:mahr','basics:family','basics:date') then 1
    when topic in ('family:who','family:first-call','family:visit','family:expectations') then 2 end
$$;

-- The agreement is signed when both members have signed it.
create function marriage.journey_pact_signed(request_id uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from marriage.conversation_agreements a where a.request_id = journey_pact_signed.request_id
    and a.data->>'womanSignedAt' is not null and a.data->>'manSignedAt' is not null)
$$;

-- What the caller may see: both members' topic ticks, but only the caller's own readiness answer and wish.
create function marriage.journey_extras(request_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid := marriage.require_communication_member(); current_stage int := (marriage.progress_view($1)->>'stage')::int;
begin
  return jsonb_build_object(
    'topics', jsonb_build_object(
      'mine', coalesce((select jsonb_agg(t.topic order by t.topic) from marriage.journey_topics t where t.request_id = $1 and t.member_id = me), '[]'::jsonb),
      'peer', coalesce((select jsonb_agg(t.topic order by t.topic) from marriage.journey_topics t where t.request_id = $1 and t.member_id <> me), '[]'::jsonb)),
    'readiness', (select jsonb_build_object('target', r.target_stage, 'answer', r.answer, 'answeredAt', r.answered_at)
      from marriage.journey_readiness r where r.request_id = $1 and r.member_id = me and r.target_stage = current_stage + 1),
    'exclusiveWish', exists(select from marriage.journey_exclusive_wishes w where w.request_id = $1 and w.member_id = me),
    'pactSigned', marriage.journey_pact_signed($1));
end $$;

-- Opens exclusivity for both members at once, with the same effects as accepting it the older way.
create function marriage.journey_open_exclusive(request_id uuid, me uuid, peer uuid) returns void language plpgsql security definer set search_path='' as $$
declare proposal uuid;
begin
  if exists(select from marriage.exclusive_members e where e.request_id = $1) then return; end if;
  select c.proposal_id into proposal from marriage.exclusive_consents c where c.request_id = $1 order by c.agreed_at limit 1;
  proposal := coalesce(proposal, gen_random_uuid());
  insert into marriage.exclusive_consents(request_id, member_id, proposal_id) values ($1, me, proposal), ($1, peer, proposal) on conflict do nothing;
  insert into marriage.exclusive_members(member_id, request_id) values (me, $1), (peer, $1);
  update marriage.member_requests r set status = 'closed', updated_at = now() where r.id <> $1 and r.status in ('accepted', 'pending')
    and (r.requester_id in (me, peer) or r.recipient_id in (me, peer));
  update marriage.introductions i set closed_at = now() where i.closed_at is null and (i.member_a in (me, peer) or i.member_b in (me, peer));
  insert into marriage.activity_notifications(recipient_id, actor_id, kind, request_id, event_key) values
    (me, peer, 'exclusive', $1, 'exclusive:' || proposal), (peer, me, 'exclusive', $1, 'exclusive:' || proposal) on conflict do nothing;
  delete from marriage.journey_exclusive_wishes w where w.request_id = $1;
end $$;

-- Opens a stage for both members in one statement, so the existing notices read "confirmed" for both.
create function marriage.journey_open_stage(request_id uuid, me uuid, peer uuid, target integer) returns void language plpgsql security definer set search_path='' as $$
declare proposal uuid;
begin
  select c.proposal_id into proposal from marriage.stage_choices c where c.request_id = $1 and c.stage = target limit 1;
  proposal := coalesce(proposal, gen_random_uuid());
  insert into marriage.stage_choices(request_id, stage, member_id, proposal_id) values ($1, target, me, proposal), ($1, target, peer, proposal) on conflict do nothing;
  delete from marriage.journey_rewinds r where r.request_id = $1;
  delete from marriage.journey_readiness r where r.request_id = $1;
end $$;

create function public.marriage_journey(request_id uuid, action text default 'read', payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me uuid := marriage.require_communication_member();
  peer uuid := marriage.progress_peer(me, $1);
  p jsonb; current_stage int; exclusive boolean; target int; answer text; topic text; opened text; changed_for_peer boolean := false;
begin
  if action not in ('read', 'topic', 'ready', 'exclusive_wish') then raise exception 'خيار غير متاح.' using errcode = '22023'; end if;
  if action <> 'read' then perform marriage.lock_member_pair(me, peer); end if;
  p := marriage.progress_view($1);
  current_stage := (p->>'stage')::int;
  exclusive := exists(select from marriage.exclusive_members e where e.request_id = $1);

  if action = 'topic' then
    topic := payload->>'topic';
    if topic is null or marriage.journey_topic_stage(topic) is null or marriage.journey_topic_stage(topic) > current_stage then
      raise exception 'هذا الموضوع غير متاح في مرحلتكما.' using errcode = '22023';
    end if;
    if coalesce((payload->>'done')::boolean, false) then
      insert into marriage.journey_topics(request_id, member_id, topic) values ($1, me, topic) on conflict do nothing;
    else
      delete from marriage.journey_topics t where t.request_id = $1 and t.member_id = me and t.topic = marriage_journey.topic;
    end if;
    changed_for_peer := true;

  elsif action = 'ready' then
    if not marriage.journey_pact_signed($1) then raise exception 'وقّعا ميثاق التعارف أولًا.' using errcode = '42501'; end if;
    target := (payload->>'target')::int;
    answer := payload->>'answer';
    if target is null or target <> current_stage + 1 or target not in (1, 2) then
      raise exception 'تغيّرت المرحلة. حدّث المسار وحاول مجددًا.' using errcode = '40001';
    end if;
    if answer is null or answer not in ('ready', 'later', 'not_fit') then raise exception 'إجابة غير معروفة.' using errcode = '22023'; end if;
    if target = 2 and answer = 'ready' and not exclusive then
      if coalesce((payload->>'exclusive')::boolean, false) is not true then
        raise exception 'التعارف الحصري شرط قبل التواصل مع الأهل.' using errcode = '22023';
      end if;
      insert into marriage.journey_exclusive_wishes(request_id, member_id) values ($1, me) on conflict do nothing;
    end if;
    insert into marriage.journey_readiness(request_id, member_id, target_stage, answer) values ($1, me, target, answer)
      on conflict on constraint journey_readiness_pkey do update set target_stage = excluded.target_stage, answer = excluded.answer, answered_at = now();
    if answer = 'ready' and exists(select from marriage.journey_readiness r where r.request_id = $1 and r.member_id = peer
        and r.target_stage = target and r.answer = 'ready') then
      if target = 2 and not exclusive then
        perform marriage.journey_open_exclusive($1, me, peer);
      end if;
      perform marriage.journey_open_stage($1, me, peer, target);
      opened := 'stage';
      changed_for_peer := true;
    end if;

  elsif action = 'exclusive_wish' then
    if not marriage.journey_pact_signed($1) then raise exception 'وقّعا ميثاق التعارف أولًا.' using errcode = '42501'; end if;
    if not exclusive then
      if coalesce((payload->>'wish')::boolean, false) then
        insert into marriage.journey_exclusive_wishes(request_id, member_id) values ($1, me) on conflict do nothing;
        -- A wish from the other member, or their earlier open request from an older app, completes it.
        if exists(select from marriage.journey_exclusive_wishes w where w.request_id = $1 and w.member_id = peer)
           or exists(select from marriage.exclusive_consents c where c.request_id = $1 and c.member_id = peer) then
          perform marriage.journey_open_exclusive($1, me, peer);
          opened := 'exclusive';
          changed_for_peer := true;
        end if;
      else
        delete from marriage.journey_exclusive_wishes w where w.request_id = $1 and w.member_id = me;
      end if;
    end if;
  end if;

  if action <> 'read' then
    perform realtime.send('{}', 'changed', 'marriage:member:' || me::text, true);
    -- The other member is only nudged when something they can see changed.
    if changed_for_peer then perform realtime.send('{}', 'changed', 'marriage:member:' || peer::text, true); end if;
  end if;
  return marriage.progress_view($1) || marriage.journey_extras($1) || jsonb_build_object('opened', opened);
end $$;

-- The family step now requires exclusivity, also for older clients; withdrawing exclusivity clears wishes.
alter function public.marriage_journey_choice(uuid, text, text, uuid, integer) rename to journey_choice_before_ladder;
alter function public.journey_choice_before_ladder(uuid, text, text, uuid, integer) set schema marriage;
revoke all on function marriage.journey_choice_before_ladder(uuid, text, text, uuid, integer) from public, anon, authenticated, service_role;
create function public.marriage_journey_choice(request_id uuid, topic text, action text, expected_id uuid default null, stage_number integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;
begin
  -- Authorize first, so the exclusivity check below reveals nothing about introductions the caller is not in.
  perform marriage.progress_peer(marriage.require_communication_member(), $1);
  if topic = 'step' and stage_number = 2 and action in ('propose', 'accept')
     and not exists(select from marriage.exclusive_members e where e.request_id = $1) then
    raise exception 'التعارف الحصري شرط قبل التواصل مع الأهل.' using errcode = '22023';
  end if;
  v := marriage.journey_choice_before_ladder($1, topic, action, expected_id, stage_number);
  if topic = 'exclusive' and action = 'clear' then
    delete from marriage.journey_exclusive_wishes w where w.request_id = $1;
  end if;
  return v;
end $$;

revoke all on function marriage.journey_topic_stage(text), marriage.journey_pact_signed(uuid), marriage.journey_extras(uuid),
  marriage.journey_open_exclusive(uuid, uuid, uuid), marriage.journey_open_stage(uuid, uuid, uuid, integer) from public, anon, authenticated, service_role;
revoke all on function public.marriage_journey(uuid, text, jsonb), public.marriage_journey_choice(uuid, text, text, uuid, integer) from public, anon, service_role;
grant execute on function public.marriage_journey(uuid, text, jsonb), public.marriage_journey_choice(uuid, text, text, uuid, integer) to authenticated;

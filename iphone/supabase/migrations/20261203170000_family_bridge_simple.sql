-- جسر الأهل, simplified.
-- Invitations belong to one accepted introduction. A member picks a relative,
-- shares the link, and the relative joins with only a name: no separate
-- signup, username, recovery key, connection code, roster vote or staff
-- approval. The room opens once both members have invited someone; both
-- members are always in it. Privacy rules for the couple's own chat, photos
-- and answers are unchanged, and staff can still revoke any link.

alter table marriage.family_link_invites
 add column connection_id text,
 add column request_id uuid references marriage.member_requests(id) on delete cascade;
create index family_link_invites_connection on marriage.family_link_invites(connection_id,member_key);

-- The current, not yet closed room of one introduction.
create function marriage.family_open_room(cid text) returns marriage.family_rooms
language sql stable set search_path='' as $$
 select * from marriage.family_rooms where connection_id=cid and status<>'closed' order by created_at desc limit 1
$$;

-- Relatives one member brought into a room (current, not departed).
create function marriage.family_side(room uuid,owner text) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',p.participant_key,'name',marriage.family_name(p.participant_key),
   'relationship',l.relationship,'joinedAt',p.accepted_at) order by p.accepted_at),'[]'::jsonb)
 from marriage.family_room_participants p join marriage.family_links l on l.id=p.link_id
 where p.room_id=room and p.role='family' and p.left_at is null and l.member_key=owner
$$;

create function marriage.family_side_count(room uuid,owner text) returns integer
language sql stable set search_path='' as $$
 select count(*)::int from marriage.family_room_participants p join marriage.family_links l on l.id=p.link_id
 where p.room_id=room and p.role='family' and p.left_at is null and l.member_key=owner
$$;

-- One screen's worth of state: for a member, one introduction; for a relative, their rooms.
create function marriage.family_match_state(actor text,cid text) returns jsonb
language plpgsql stable set search_path='' as $$
declare peer text; r marriage.family_rooms; live boolean; readable boolean;
begin
 if actor like 'family:%' then
  return jsonb_build_object('role','guardian','participantId',actor,
   'displayName',(select display_name from marriage.family_accounts where user_id=substring(actor from 8)::uuid),
   'rooms',coalesce((select jsonb_agg(x.item order by x.created_at desc) from (
     select rr.created_at,jsonb_build_object('id',rr.id,'connectionId',rr.connection_id,
      'status',case when rr.status='closed' or p.left_at is not null then 'closed' when rr.status='pending' then 'waiting'
        when marriage.family_room_live(rr) then 'active' else 'closed' end,
      'canRead',marriage.family_room_can_read(actor,rr),
      'unread',case when marriage.family_room_can_read(actor,rr) then (select count(*) from marriage.family_messages m where m.room_id=rr.id and m.sender_key<>actor
        and m.created_at>coalesce((select read_at from marriage.family_reads where room_id=rr.id and participant_key=actor),'-infinity'::timestamptz)) else 0 end,
      'inviterName',marriage.family_name(l.member_key),'relationship',l.relationship,'left',p.left_at is not null,
      'participants',coalesce((select jsonb_agg(jsonb_build_object('id',q.participant_key,'name',marriage.family_name(q.participant_key),'role',q.role) order by q.role desc,q.accepted_at)
        from marriage.family_room_participants q where q.room_id=rr.id and q.left_at is null and rr.status='active'),'[]'::jsonb)) item
     from marriage.family_room_participants p join marriage.family_rooms rr on rr.id=p.room_id
     left join marriage.family_links l on l.id=p.link_id
     where p.participant_key=actor order by rr.created_at desc limit 20) x),'[]'::jsonb));
 end if;
 peer:=marriage.family_peer(actor,cid);
 if peer is null then return jsonb_build_object('role','member','connectionId',cid,'available',false); end if;
 r:=marriage.family_open_room(cid);
 if r.id is not null then live:=marriage.family_room_live(r); readable:=marriage.family_room_can_read(actor,r); end if;
 return jsonb_build_object('role','member','connectionId',cid,'available',true,'participantId',actor,
  'peerName',marriage.family_name(peer),
  'mine',exists(select 1 from marriage.family_bridge_consents where connection_id=cid and member_key=actor),
  'peerInvited',exists(select 1 from marriage.family_bridge_consents where connection_id=cid and member_key=peer),
  'room',case when r.id is null then null else jsonb_build_object('id',r.id,
    'status',case when r.status='pending' then 'waiting' when live then 'active' else 'closed' end,
    'canRead',readable,
    'unread',case when readable then (select count(*) from marriage.family_messages m where m.room_id=r.id and m.sender_key<>actor
      and m.created_at>coalesce((select read_at from marriage.family_reads where room_id=r.id and participant_key=actor),'-infinity'::timestamptz)) else 0 end,
    'participants',coalesce((select jsonb_agg(jsonb_build_object('id',q.participant_key,'name',marriage.family_name(q.participant_key),'role',q.role) order by q.role desc,q.accepted_at)
      from marriage.family_room_participants q where q.room_id=r.id and q.left_at is null),'[]'::jsonb)) end,
  'myFamily',case when r.id is null then '[]'::jsonb else marriage.family_side(r.id,actor) end,
  'peerFamily',case when r.id is null then '[]'::jsonb else marriage.family_side(r.id,peer) end,
  'invites',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'relationship',i.relationship,'expiresAt',i.expires_at) order by i.created_at)
    from marriage.family_link_invites i where i.member_key=actor and i.connection_id=cid and i.expires_at>now()),'[]'::jsonb));
end $$;

alter function marriage.family_command(text,text,jsonb) rename to family_command_before_simple;
create function marriage.family_command(actor text,command text,input jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare guardian boolean:=actor like 'family:%'; cid text; peer text; r marriage.family_rooms; inv marriage.family_link_invites;
 token text; code text; target text; fid uuid;
begin
 if input is null or jsonb_typeof(input)<>'object' or octet_length(input::text)>6000 then raise exception 'طلب جسر الأهل غير صالح.' using errcode='22023'; end if;
 cid:=input->>'connectionId';
 -- The old front door (accounts, codes, member and staff link approval, roster votes) is retired.
 if command in('register','claim_link','approve_link','invite_link','create_room','approve_room','accept_room') then
  raise exception 'تغيّرت طريقة إشراك الأهل. ادعُ أهلك من «إشراك الأهل» داخل التعارف.' using errcode='22023';
 end if;
 if command='match_state' then
  if not guardian and cid is null then raise exception 'اختر التعارف أولًا.' using errcode='22023'; end if;
  return marriage.family_match_state(actor,cid);
 elsif command in('invite','remove_relative') then
  if guardian then raise exception 'الدعوة تبدأ من صاحب الحساب.' using errcode='42501'; end if;
  if not marriage.family_member_active(actor) then raise exception 'الحساب غير متاح لهذه الخطوة.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('family-actor:'||actor,0));
  -- Same connection lock order as closure, block and consent withdrawal.
  if actor like 'test:%' then perform 1 from nisfayn_test.room where id for share;
  elsif cid ~ '^[0-9a-f-]{36}$' then perform 1 from marriage.member_requests where id=cid::uuid for share; end if;
  perform pg_advisory_xact_lock(hashtextextended('family-connection:'||coalesce(cid,''),0));
  peer:=marriage.family_peer(actor,cid);
  if peer is null then raise exception 'يلزم تعارف مقبول ونشط بينكما.' using errcode='42501'; end if;
  if command='remove_relative' then
   target:=input->>'participantId';
   if target is null or target!~'^family:[0-9a-f-]{36}$' then raise exception 'اختر من تريد إزالته.' using errcode='22023'; end if;
   fid:=substring(target from 8)::uuid;
   if not exists(select 1 from marriage.family_links where family_id=fid and member_key=actor) then raise exception 'يمكنك إزالة من دعوتهم أنت فقط.' using errcode='42501'; end if;
   -- Mark departure first so removing the link does not close the room for everyone.
   update marriage.family_room_participants p set accepted_at=coalesce(p.accepted_at,clock_timestamp()),left_at=clock_timestamp()
    from marriage.family_rooms rr where rr.id=p.room_id and rr.connection_id=cid and p.participant_key=target and p.left_at is null;
   delete from marriage.family_links where family_id=fid and member_key=actor;
   delete from auth.sessions where user_id=fid;
   return marriage.family_match_state(actor,cid);
  end if;
  if input->>'relationship' is null or input->>'relationship' not in('father','mother','brother','sister','relative') then raise exception 'اختر صلة القرابة.' using errcode='22023'; end if;
  -- Sending a new link for someone replaces their unused one.
  if input->>'replaceInviteId' ~ '^[0-9a-f-]{36}$' then delete from marriage.family_link_invites where id=(input->>'replaceInviteId')::uuid and member_key=actor; end if;
  delete from marriage.family_link_invites where member_key=actor and expires_at<=now();
  -- Inviting your own family is your consent for this introduction.
  insert into marriage.family_bridge_consents(connection_id,request_id,member_key)
   values(cid,case when actor like 'member:%' then cid::uuid end,actor) on conflict do nothing;
  r:=marriage.family_open_room(cid);
  if r.id is null then
   insert into marriage.family_rooms(connection_id,request_id,member_a,member_b,created_by,title)
    values(cid,case when actor like 'member:%' then cid::uuid end,actor,peer,actor,'غرفة الأهل') returning * into r;
   insert into marriage.family_room_participants(room_id,participant_key,role,accepted_at)
    values(r.id,actor,'member',clock_timestamp()),(r.id,peer,'member',clock_timestamp());
  end if;
  insert into marriage.family_room_approvals(room_id,member_key) values(r.id,actor) on conflict do nothing;
  if r.status='pending' and exists(select 1 from marriage.family_room_approvals where room_id=r.id and member_key=peer) then
   update marriage.family_rooms set status='active' where id=r.id;
  end if;
  if marriage.family_side_count(r.id,actor)+(select count(*) from marriage.family_link_invites where member_key=actor and connection_id=cid and expires_at>now())>=3 then
   raise exception 'يمكنك دعوة ثلاثة من أهلك. أزل أحدهم أو ألغِ دعوة لم تُستخدم.' using errcode='22023';
  end if;
  token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  code:=translate(upper(substr(encode(sha256((gen_random_uuid()::text||gen_random_uuid()::text)::bytea),'hex'),1,12)),'01','GH');
  insert into marriage.family_link_invites(member_key,member_id,test_actor,token_hash,code_hash,relationship,expires_at,connection_id,request_id)
   values(actor,case when actor like 'member:%' then substring(actor from 8)::uuid end,case when actor like 'test:%' then substring(actor from 6) end,
    sha256(token::bytea),sha256(code::bytea),input->>'relationship',now()+interval '7 days',cid,case when actor like 'member:%' then cid::uuid end)
   returning * into inv;
  return jsonb_build_object('token',token,'expiresAt',inv.expires_at,'inviteId',inv.id,'state',marriage.family_match_state(actor,cid));
 elsif command='consent' and input->'agree'='false'::jsonb then
  -- «إيقاف مشاركة الأهل» also cancels unused links for this introduction.
  perform marriage.family_command_before_simple(actor,command,input);
  delete from marriage.family_link_invites where connection_id=cid and member_key in(actor,marriage.family_peer(actor,cid));
  return marriage.family_match_state(actor,cid);
 end if;
 return marriage.family_command_before_simple(actor,command,input);
end $$;

-- Removing one relative (by the member, by staff, or by deleting their
-- account) removes only that person. Their messages stay for the others.
create or replace function marriage.family_close_link_rooms() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update marriage.family_room_participants set accepted_at=coalesce(accepted_at,clock_timestamp()),left_at=clock_timestamp()
  where link_id=old.id and left_at is null;
 return old;
end $$;
create or replace function marriage.family_close_reviewed_link() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.admin_review='approved' and new.admin_review<>'approved' then
  update marriage.family_room_participants set accepted_at=coalesce(accepted_at,clock_timestamp()),left_at=clock_timestamp()
   where link_id=new.id and left_at is null;
  delete from auth.sessions where user_id=new.family_id;
 end if;
 return new;
end $$;

-- Called only by the family-join service after it creates the relative's
-- sign-in. The name is a declaration, never proof of identity or guardianship.
create function marriage.family_join(account_id uuid,invite_token text,display_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare inv marriage.family_link_invites; r marriage.family_rooms; lid uuid; name text:=btrim(coalesce(display_name,''));
begin
 if invite_token is null or lower(invite_token)!~'^[0-9a-f]{64}$' then raise exception 'رابط الدعوة غير صالح.' using errcode='22023'; end if;
 if length(name) not between 2 and 60 then raise exception 'اكتب اسمك من حرفين إلى ٦٠ حرفًا.' using errcode='22023'; end if;
 if not exists(select 1 from auth.users where id=account_id and raw_app_meta_data->>'guardian_account'='true')
  or exists(select 1 from marriage.family_accounts where user_id=account_id)
  or exists(select 1 from marriage.staff_accounts where user_id=account_id)
  or exists(select 1 from marriage.members m where m.id=account_id and(m.review_status<>'draft' or exists(select 1 from marriage.profiles where member_id=m.id)))
 then raise exception 'Family account unavailable' using errcode='42501'; end if;
 select * into inv from marriage.family_link_invites where token_hash=sha256(lower(invite_token)::bytea) and expires_at>now() and connection_id is not null for update;
 if inv.id is null then raise exception 'انتهت صلاحية الدعوة أو استُخدمت. اطلب رابطًا جديدًا ممن دعاك.' using errcode='P0002'; end if;
 if inv.member_key like 'test:%' then perform 1 from nisfayn_test.room where id for share;
 else perform 1 from marriage.member_requests where id=inv.request_id for share; end if;
 perform pg_advisory_xact_lock(hashtextextended('family-connection:'||inv.connection_id,0));
 r:=marriage.family_open_room(inv.connection_id);
 if r.id is null or marriage.family_peer(inv.member_key,inv.connection_id) is null or not marriage.family_member_active(inv.member_key)
  or not exists(select 1 from marriage.family_bridge_consents where connection_id=inv.connection_id and member_key=inv.member_key)
 then raise exception 'لم تعد هذه الدعوة متاحة.' using errcode='P0002'; end if;
 if marriage.family_side_count(r.id,inv.member_key)>=3 then raise exception 'اكتمل عدد المدعوين من هذه العائلة.' using errcode='22023'; end if;
 insert into marriage.family_accounts(user_id,display_name,consent_version) values(account_id,name,'family-v1');
 -- Auth's welcome trigger creates an empty matching draft for every user; a relative has none.
 delete from marriage.members m where m.id=account_id and m.review_status='draft' and not exists(select 1 from marriage.profiles where member_id=m.id);
 insert into marriage.family_links(member_key,member_id,test_actor,family_id,relationship,status,approved_at,admin_review,admin_reviewed_at,admin_reason,admin_revision)
  values(inv.member_key,inv.member_id,inv.test_actor,account_id,inv.relationship,'active',clock_timestamp(),'approved',clock_timestamp(),'دعوة مباشرة من العضو',1)
  returning id into lid;
 insert into marriage.family_room_participants(room_id,participant_key,family_id,link_id,role,accepted_at)
  values(r.id,'family:'||account_id::text,account_id,lid,'family',clock_timestamp());
 delete from marriage.family_link_invites where id=inv.id;
 return jsonb_build_object('roomId',r.id,'state',marriage.family_match_state('family:'||account_id::text,null));
end $$;
create function public.family_join(account_id uuid,invite_token text,display_name text) returns jsonb
language sql security invoker set search_path='' as $$select marriage.family_join($1,$2,$3)$$;

-- What the relative sees before joining: who invited them. The 64-character
-- token is the secret; nothing else about the member is revealed.
create function marriage.family_invite_preview(invite_token text) returns jsonb
language sql stable security definer set search_path='' as $$
 select case when lower(coalesce(invite_token,''))~'^[0-9a-f]{64}$' then (
  select jsonb_build_object('inviterName',marriage.family_name(i.member_key),'relationship',i.relationship,'expiresAt',i.expires_at)
  from marriage.family_link_invites i
  where i.token_hash=sha256(lower(invite_token)::bytea) and i.expires_at>now() and i.connection_id is not null
   and marriage.family_member_active(i.member_key)) end
$$;
create function public.marriage_family_invite(invite_token text) returns jsonb
language sql security invoker set search_path='' as $$select marriage.family_invite_preview($1)$$;

revoke all on function marriage.family_open_room(text),marriage.family_side(uuid,text),marriage.family_side_count(uuid,text),
 marriage.family_match_state(text,text),marriage.family_command(text,text,jsonb),marriage.family_command_before_simple(text,text,jsonb),
 marriage.family_join(uuid,text,text),public.family_join(uuid,text,text),
 marriage.family_invite_preview(text),public.marriage_family_invite(text) from public,anon,authenticated,service_role;
grant execute on function marriage.family_join(uuid,text,text),public.family_join(uuid,text,text) to service_role;
grant execute on function marriage.family_invite_preview(text),public.marriage_family_invite(text) to anon,authenticated;

-- "I prefer to communicate in writing." A member who is deaf or hard of hearing, or who simply cannot
-- listen, turns this on once. Only people in an accepted introduction with them can tell, so the app can
-- stop offering them voice notes and calls. It states a preference and nothing about why.
create table marriage.text_first (
  member_id uuid primary key references marriage.members(id) on delete cascade,
  since timestamptz not null default now()
);
alter table marriage.text_first enable row level security;
revoke all on marriage.text_first from public, anon, authenticated;

-- Reads the caller's own preference; with `enabled`, sets it first.
create function public.marriage_text_first(enabled boolean default null) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=marriage.require_member();
begin
  if enabled is true then
    insert into marriage.text_first(member_id) values(me) on conflict (member_id) do nothing;
  elsif enabled is false then
    delete from marriage.text_first t where t.member_id=me;
  end if;
  return exists(select from marriage.text_first t where t.member_id=me);
end $$;

-- The caller's accepted introductions where the other person prefers writing.
create function public.marriage_text_first_peers() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(r.id),'[]'::jsonb)
  from (select marriage.require_member() id) me
  join marriage.member_requests r on r.status='accepted' and me.id in (r.requester_id,r.recipient_id)
  join marriage.text_first t on t.member_id=case when r.requester_id=me.id then r.recipient_id else r.requester_id end;
$$;

revoke all on function public.marriage_text_first(boolean),public.marriage_text_first_peers() from public,anon,authenticated,service_role;
grant execute on function public.marriage_text_first(boolean),public.marriage_text_first_peers() to authenticated;

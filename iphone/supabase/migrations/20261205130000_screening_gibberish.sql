-- Registration screening reads profile text for keyboard noise («Sjsjsjsjss», «ههههههه»): a text
-- whose letters are almost all one short repeated chunk, or no more than three distinct letters.
-- It only adds a note for the reviewer; it never blocks or changes a save.
create function marriage.screening_gibberish(body text) returns boolean
language sql immutable set search_path = '' as $$
  with t as (select lower(regexp_replace(coalesce(body, ''), '[^a-zA-Zء-ي]', '', 'g')) letters)
  select length(letters) >= 6 and (
    (select count(distinct c) from regexp_split_to_table(letters, '') c) <= 3
    or length(regexp_replace(letters, '(.{1,4})\1{2,}', '', 'g')) * 10 <= length(letters) * 3)
  from t
$$;

alter function marriage.compute_registration_screening(uuid) rename to compute_registration_screening_before_gibberish;
create function marriage.compute_registration_screening(target uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
  result jsonb := marriage.compute_registration_screening_before_gibberish(target);
  noise jsonb;
begin
  if result is null then return null; end if;
  select coalesce(jsonb_agg(distinct t.field), '[]'::jsonb) into noise
    from marriage.profile_public_texts(marriage.profile_json(target)) t where marriage.screening_gibberish(t.body);
  result := jsonb_set(result, '{writing,gibberish}', noise);
  update marriage.registration_screenings set signals = result where member_id = target;
  return result;
end $$;
revoke all on function marriage.screening_gibberish(text), marriage.compute_registration_screening(uuid),
  marriage.compute_registration_screening_before_gibberish(uuid) from public, anon, authenticated, service_role;

-- Applications already screened gain the new signal now.
do $$ declare member uuid; begin
  for member in select member_id from marriage.registration_screenings loop
    begin perform marriage.compute_registration_screening(member); exception when others then null; end;
  end loop;
end $$;

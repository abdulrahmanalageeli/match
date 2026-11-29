create function marriage.luna_job_text(value text) returns text
language sql immutable set search_path='' as $$
  select trim(regexp_replace(marriage.luna_normalize(value), '[^[:alnum:]ء-ي٠-٩۰-۹]+', ' ', 'g'))
$$;

-- A published occupation already refers to the member. A self-authored bio
-- needs an affirmative first-person assertion and a complete title.
create function marriage.luna_job_title_matches(card jsonb, terms jsonb) returns boolean
language sql immutable set search_path='' as $$
  with patterns as (
    select '^(?:[وف] ?)?(?:انا (?:(?:اعمل|اشتغل) )?|(?:اعمل|اشتغل|مهنتي|وظيفتي|مسماي الوظيفي) )|^(?:i (?:am|m|work as)|my (?:job|occupation|profession) is) (?:an? )?' as prefix,
      '^ (?:في .+|بمستشفي .+|بمركز .+|و ?(?:اسكن|اعيش|احب|اهتم) .+|(?:in|at|and i) .+)$' as context,
      '(^| )(?:سابقا|سابق|سابقه|في السابق|متقاعد|متقاعده|كنت|توقفت|اعتزلت|تركت|في المستقبل|في احلامي|في مسلسل|في فيلم|former|formerly|previously|retired|no longer|used to|not anymore|in the future|in my dreams|in a film|in a movie|in a tv show)( |$)' as ungrounded
  ), titles as (
    select marriage.luna_job_text(value) as title from jsonb_array_elements_text(terms)
  ), clauses as (
    select marriage.luna_job_text(part[1]) as clause, part[2] as separator,
      lead(marriage.luna_job_text(part[1])) over (order by position) as next_clause
    from regexp_matches(case when coalesce(card->>'familyManager','') !~ '[^[:space:]]'
      then coalesce(card->>'bio','') else '' end, E'([^.!?؟،,؛;\\r\\n]+)([.!?؟،,؛;\\r\\n]+|$)', 'g')
      with ordinality as matches(part,position)
  ), assertions as (
    select regexp_replace(clause, prefix, '') as claimed_title, context
    from patterns cross join clauses
    where separator !~ '[?؟]' and clause ~ prefix and clause !~ ungrounded
      and (separator !~ '[،,]' or coalesce(next_clause,'') !~ '^(?:سابقا|في السابق|في المستقبل|formerly|previously|in the past|in the future|not anymore)$')
  )
  select exists (
    select 1 from titles where length(title) >= 2 and (
      marriage.luna_job_text(card->>'occupation') = title or exists (
        select 1 from assertions
        cross join lateral (values (title), ('ك' || title)) as alias(value)
        where left(claimed_title, length(alias.value)) = alias.value
          and (claimed_title = alias.value or substr(claimed_title, length(alias.value) + 1) ~ context)
      )
    )
  )
$$;

revoke all on function marriage.luna_job_text(text), marriage.luna_job_title_matches(jsonb,jsonb)
  from public, anon, authenticated, service_role;

do $migration$
declare
  score_definition text := pg_get_functiondef('marriage.luna_score(jsonb,jsonb)'::regprocedure);
  score_anchor text := '    elsif field=''verificationBadge'' then';
  browse_definition text := pg_get_functiondef('marriage.browse(jsonb)'::regprocedure);
  browse_anchor text := '     ||jsonb_build_object(''eligible'',can_request)';
begin
  if strpos(score_definition,score_anchor)=0 or strpos(browse_definition,browse_anchor)=0 then
    raise exception 'Unexpected Luna search definition';
  end if;
  execute replace(score_definition,score_anchor,$branch$    elsif field='jobTitle' then
      -- A different title or silence does not establish an excluded title.
      if kind='exclude' then return -1; end if;
      hit := marriage.luna_job_title_matches(card,terms);
$branch$ || score_anchor);
  execute replace(browse_definition,browse_anchor,browse_anchor || $projection$
     ||case when options ? 'luna' then jsonb_build_object('lunaPreferenceScore',luna_rank) else '{}'::jsonb end$projection$);
end $migration$;

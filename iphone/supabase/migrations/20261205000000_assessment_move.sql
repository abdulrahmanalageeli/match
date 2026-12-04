-- A member saved on an older questionnaire can move to the current one at any time:
-- the 30-day window for compatibility edits does not hold that move. Later edits keep the window.
do $patch$
declare body text := pg_get_functiondef('marriage.apply_profile_before_integrity(jsonb)'::regprocedure);
  find text := 'if last_edit + interval ''30 days''>now() then';
begin
  if strpos(body, find) = 0 then raise exception 'apply_profile_before_integrity changed: 30-day check not found'; end if;
  execute replace(body, find, 'if last_edit + interval ''30 days''>now()
      and not (original->>''assessmentVersion'' is distinct from ''marriage-v4'' and payload->>''assessmentVersion''=''marriage-v4'') then');
end
$patch$;

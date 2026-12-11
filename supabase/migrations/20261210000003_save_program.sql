-- Stage 3: lets a signed-in user save their own program from the app in one atomic call.
-- Edits the user's latest program version in place (logged sessions keep their own exercise
-- snapshots); the first save creates version 1. Runs as the caller, so row-level security applies.
create or replace function public.save_program(p jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  ver integer;
  d jsonb; e jsonb; wd jsonb;
  di integer := 0; ei integer;
  first_wd integer;
  pname text := trim(coalesce(p->>'name', ''));
  weeks integer := coalesce((p->>'durationWeeks')::integer, 16);
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if pname = '' then raise exception 'Program name is required'; end if;
  if weeks < 1 then raise exception 'Duration must be at least 1 week'; end if;
  if jsonb_typeof(p->'days') <> 'array' or jsonb_array_length(p->'days') = 0 then
    raise exception 'Add at least one day';
  end if;

  select max(version) into ver from public.workout_program_versions where user_id = uid;
  if ver is null then
    ver := 1;
    insert into public.workout_program_versions (user_id, version, name, effective_from, duration_weeks)
    values (uid, ver, pname, coalesce((p->>'effectiveFrom')::date, current_date), weeks);
  else
    update public.workout_program_versions set name = pname, duration_weeks = weeks
    where user_id = uid and version = ver;
    delete from public.workout_program_days where user_id = uid and version = ver; -- cascades to exercises + schedule
  end if;

  for d in select * from jsonb_array_elements(p->'days') loop
    di := di + 1;
    if trim(coalesce(d->>'label', '')) = '' then raise exception 'Every day needs a name'; end if;
    if jsonb_array_length(coalesce(d->'weekdays', '[]'::jsonb)) = 0 then
      raise exception 'Day "%" needs at least one weekday', d->>'label';
    end if;
    first_wd := (d->'weekdays'->>0)::integer;
    insert into public.workout_program_days (user_id, version, day_key, label, weekday, is_rest_day, sort_order)
    values (uid, ver, d->>'dayKey', trim(d->>'label'), first_wd, false, di);
    for wd in select * from jsonb_array_elements(d->'weekdays') loop
      insert into public.workout_program_schedule (user_id, version, weekday, day_key)
      values (uid, ver, (wd #>> '{}')::integer, d->>'dayKey');
    end loop;
    ei := 0;
    for e in select * from jsonb_array_elements(coalesce(d->'exercises', '[]'::jsonb)) loop
      ei := ei + 1;
      insert into public.workout_program_exercises
        (user_id, version, day_key, exercise_id, exercise_name, prescribed_sets, rep_range, notes, finisher, sort_order, repdb_exercise_id, unit)
      values (uid, ver, d->>'dayKey', e->>'id', e->>'name', (e->>'sets')::integer,
              nullif(trim(coalesce(e->>'repRange', '')), ''), e->>'notes', e->>'finisher', ei,
              nullif(e->>'catalogId', ''), coalesce(e->>'unit', 'kg'));
    end loop;
  end loop;
  return ver;
end;
$$;

revoke all on function public.save_program(jsonb) from public, anon;
grant execute on function public.save_program(jsonb) to authenticated;

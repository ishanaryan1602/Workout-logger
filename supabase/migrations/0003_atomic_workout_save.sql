-- Atomically persist a workout session and all of its sets.
-- SECURITY INVOKER preserves the caller's existing RLS policies.
create or replace function public.save_workout(
  p_session_id uuid,
  p_day_key text,
  p_template_version integer,
  p_started_at timestamptz,
  p_completed_at timestamptz,
  p_notes text,
  p_sets jsonb default '[]'::jsonb
)
returns public.workout_sessions
language plpgsql
security invoker
set search_path = public
as $$
declare
  saved_session public.workout_sessions;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if jsonb_typeof(p_sets) <> 'array' then
    raise exception 'p_sets must be a JSON array' using errcode = '22023';
  end if;

  insert into public.workout_sessions (
    id, user_id, day_key, template_version, started_at, completed_at, status, notes, updated_at
  ) values (
    p_session_id, auth.uid(), p_day_key, p_template_version, p_started_at, p_completed_at, 'completed', p_notes, now()
  )
  on conflict (id) do update set
    day_key = excluded.day_key,
    template_version = excluded.template_version,
    started_at = excluded.started_at,
    completed_at = excluded.completed_at,
    status = excluded.status,
    notes = excluded.notes,
    updated_at = now()
  where public.workout_sessions.user_id = auth.uid()
  returning * into saved_session;

  if saved_session.id is null then
    raise exception 'Workout does not belong to the authenticated user' using errcode = '42501';
  end if;

  delete from public.workout_sets
  where session_id = p_session_id and user_id = auth.uid();

  insert into public.workout_sets (
    session_id, user_id, exercise_id, exercise_name, prescribed_sets,
    set_number, weight, repetitions, actual_rir, completed
  )
  select
    p_session_id,
    auth.uid(),
    item.exercise_id,
    item.exercise_name,
    item.prescribed_sets,
    item.set_number,
    item.weight,
    item.repetitions,
    item.actual_rir,
    item.completed
  from jsonb_to_recordset(p_sets) as item(
    exercise_id text,
    exercise_name text,
    prescribed_sets integer,
    set_number integer,
    weight numeric,
    repetitions integer,
    actual_rir numeric,
    completed boolean
  );

  return saved_session;
end;
$$;

revoke all on function public.save_workout(uuid, text, integer, timestamptz, timestamptz, text, jsonb) from public, anon;
grant execute on function public.save_workout(uuid, text, integer, timestamptz, timestamptz, text, jsonb) to authenticated;

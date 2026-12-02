-- Database-owned workout program catalog.
-- Workout sessions keep their existing exercise snapshots; these tables only
-- describe the plan used to create new sessions.

create table if not exists public.workout_program_versions (
  version integer primary key,
  name text not null,
  effective_from date not null unique,
  duration_weeks integer not null check (duration_weeks > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.workout_program_days (
  version integer not null references public.workout_program_versions(version) on delete cascade,
  day_key text not null check (day_key in ('push-a', 'pull-a', 'legs-a', 'push-b', 'pull-b', 'legs-b')),
  label text not null,
  weekday smallint not null check (weekday between 0 and 6),
  is_rest_day boolean not null default false,
  sort_order integer not null check (sort_order > 0),
  primary key (version, day_key),
  unique (version, weekday)
);

create table if not exists public.workout_program_exercises (
  version integer not null,
  day_key text not null,
  exercise_id text not null,
  exercise_name text not null,
  prescribed_sets integer not null check (prescribed_sets > 0),
  rep_range text,
  notes text,
  finisher text,
  sort_order integer not null check (sort_order > 0),
  primary key (version, day_key, exercise_id),
  unique (version, day_key, sort_order),
  foreign key (version, day_key) references public.workout_program_days(version, day_key) on delete cascade
);

create index if not exists workout_program_days_schedule_idx
  on public.workout_program_days (version, weekday, sort_order);

alter table public.workout_sets
  add column if not exists exercise_order integer;

alter table public.workout_program_versions enable row level security;
alter table public.workout_program_days enable row level security;
alter table public.workout_program_exercises enable row level security;

drop policy if exists "Authenticated users read workout program versions" on public.workout_program_versions;
create policy "Authenticated users read workout program versions"
  on public.workout_program_versions for select to authenticated using (true);

drop policy if exists "Authenticated users read workout program days" on public.workout_program_days;
create policy "Authenticated users read workout program days"
  on public.workout_program_days for select to authenticated using (true);

drop policy if exists "Authenticated users read workout program exercises" on public.workout_program_exercises;
create policy "Authenticated users read workout program exercises"
  on public.workout_program_exercises for select to authenticated using (true);

revoke all on public.workout_program_versions, public.workout_program_days, public.workout_program_exercises from anon;
grant select on public.workout_program_versions, public.workout_program_days, public.workout_program_exercises to authenticated;

insert into public.workout_program_versions (version, name, effective_from, duration_weeks)
values
  (1, 'PPL Hypertrophy', '2020-01-01', 16),
  (2, 'PPL Hypertrophy', '2026-11-30', 16)
on conflict (version) do update set
  name = excluded.name,
  effective_from = excluded.effective_from,
  duration_weeks = excluded.duration_weeks;

insert into public.workout_program_days (version, day_key, label, weekday, is_rest_day, sort_order)
values
  (1, 'push-a', 'Push workout', 1, false, 1),
  (1, 'pull-a', 'Pull workout', 2, false, 2),
  (1, 'legs-a', 'Leg A workout', 3, false, 3),
  (1, 'push-b', 'Push workout', 4, false, 4),
  (1, 'pull-b', 'Pull workout', 5, false, 5),
  (1, 'legs-b', 'Leg B workout', 6, false, 6),
  (2, 'push-a', 'Push', 1, false, 1),
  (2, 'pull-a', 'Pull', 2, false, 2),
  (2, 'legs-a', 'Legs', 3, false, 3),
  (2, 'push-b', 'Push Hybrid', 5, false, 4),
  (2, 'pull-b', 'Pull Hybrid', 6, false, 5)
on conflict (version, day_key) do update set
  label = excluded.label,
  weekday = excluded.weekday,
  is_rest_day = excluded.is_rest_day,
  sort_order = excluded.sort_order;

insert into public.workout_program_exercises (version, day_key, exercise_id, exercise_name, prescribed_sets, rep_range, finisher, sort_order)
values
  (1, 'push-a', 'incline-db-press', 'Incline Dumbbell Press', 2, '6–8', null, 1),
  (1, 'push-a', 'recline-biceps-curl', 'Recline Biceps Curl', 3, '6–8', null, 2),
  (1, 'push-a', 'machine-flat-press', 'Flat Machine Press', 2, '6–8', null, 3),
  (1, 'push-a', 'lateral-raise', 'Lateral Raise', 3, '10–15', null, 4),
  (1, 'push-a', 'cable-crunch', 'Cable Crunch', 3, '8–12', null, 5),
  (1, 'pull-a', 'wide-grip-lat-pulldown', 'Wide-Grip Lat Pulldown', 2, '6–8', null, 1),
  (1, 'pull-a', 'lying-triceps-pushdown', 'Lying-on-Bench Triceps Pushdown', 3, '6–8', null, 2),
  (1, 'pull-a', 'chest-supported-row', 'Chest-Supported Row', 2, '6–8', 'Kelso Shrugs: Immediately after technical failure on the final chest-supported row set of both Pull days.', 3),
  (1, 'pull-a', 'single-arm-cable-row', 'Single-Arm Cable Row', 2, '6–8', null, 4),
  (1, 'pull-a', 'reverse-pec-deck', 'Reverse Pec Deck Fly', 2, '10–15', null, 5),
  (1, 'pull-a', 'reverse-curl', 'Reverse Curl', 2, '10–15', null, 6),
  (1, 'legs-a', 'db-shoulder-press', 'DB Shoulder Press', 2, '6–8', null, 1),
  (1, 'legs-a', 'leg-press', 'Leg Press', 2, '6–10', null, 2),
  (1, 'legs-a', 'leg-curl', 'Leg Curl', 2, '8–12', null, 3),
  (1, 'legs-a', 'leg-extension', 'Leg Extension', 2, '8–12', null, 4),
  (1, 'legs-a', 'db-shrugs', 'DB Shrugs', 2, '6–10', null, 5),
  (1, 'legs-a', 'cable-wrist-curl', 'Cable Wrist Curl', 2, '10–15', null, 6),
  (1, 'push-b', 'incline-db-press', 'Incline Dumbbell Press', 2, '6–8', null, 1),
  (1, 'push-b', 'recline-biceps-curl', 'Recline Biceps Curl', 3, '6–8', null, 2),
  (1, 'push-b', 'machine-flat-press', 'Flat Machine Press', 2, '6–8', null, 3),
  (1, 'push-b', 'lateral-raise', 'Lateral Raise', 3, '10–15', null, 4),
  (1, 'push-b', 'cable-crunch', 'Cable Crunch', 3, '8–12', null, 5),
  (1, 'pull-b', 'wide-grip-lat-pulldown', 'Wide-Grip Lat Pulldown', 2, '6–8', null, 1),
  (1, 'pull-b', 'lying-triceps-pushdown', 'Lying-on-Bench Triceps Pushdown', 3, '6–8', null, 2),
  (1, 'pull-b', 'chest-supported-row', 'Chest-Supported Row', 2, '6–8', 'Kelso Shrugs: Immediately after technical failure on the final chest-supported row set of both Pull days.', 3),
  (1, 'pull-b', 'single-arm-cable-row', 'Single-Arm Cable Row', 2, '6–8', null, 4),
  (1, 'pull-b', 'reverse-pec-deck', 'Reverse Pec Deck Fly', 2, '10–15', null, 5),
  (1, 'pull-b', 'reverse-curl', 'Reverse Curl', 2, '10–15', null, 6),
  (1, 'legs-b', 'db-shoulder-press', 'DB Shoulder Press', 2, '6–8', null, 1),
  (1, 'legs-b', 'romanian-deadlift', 'Romanian Deadlift', 2, '6–8', null, 2),
  (1, 'legs-b', 'leg-extension', 'Leg Extension', 2, '8–12', null, 3),
  (1, 'legs-b', 'leg-curl', 'Leg Curl', 2, '8–12', null, 4),
  (1, 'legs-b', 'db-shrugs', 'DB Shrugs', 2, '6–10', null, 5),
  (1, 'legs-b', 'cable-wrist-curl', 'Cable Wrist Curl', 2, '10–15', null, 6),
  (2, 'push-a', 'incline-db-press', 'Incline Dumbbell Press', 2, '6–8', null, 1),
  (2, 'push-a', 'recline-biceps-curl', 'Recline Biceps Curl', 3, '6–8', null, 2),
  (2, 'push-a', 'machine-flat-press', 'Flat Machine Press', 2, '6–8', null, 3),
  (2, 'push-a', 'lateral-raise', 'Lateral Raise', 3, '10–15', null, 4),
  (2, 'push-a', 'cable-crunch', 'Cable Crunch', 3, '8–12', null, 5),
  (2, 'pull-a', 'wide-grip-lat-pulldown', 'Wide-Grip Lat Pulldown', 2, '6–8', null, 1),
  (2, 'pull-a', 'lying-triceps-pushdown', 'Lying-on-Bench Triceps Pushdown', 3, '6–8', null, 2),
  (2, 'pull-a', 'chest-supported-row', 'Chest-Supported Row', 2, '6–8', 'Kelso Shrugs: Immediately after technical failure on the final chest-supported row set of both Pull days.', 3),
  (2, 'pull-a', 'close-grip-supinated-lat-pulldown', 'Close-Grip Supinated Lat Pulldown', 2, '6–8', null, 4),
  (2, 'pull-a', 'reverse-pec-deck', 'Reverse Pec Deck Fly', 2, '10–15', null, 5),
  (2, 'pull-a', 'reverse-curl', 'Reverse Curl', 3, '10–15', null, 6),
  (2, 'legs-a', 'db-shoulder-press', 'DB Shoulder Press', 2, '6–8', null, 1),
  (2, 'legs-a', 'leg-press', 'Leg Press', 2, '6–10', null, 2),
  (2, 'legs-a', 'stiff-leg-deadlift', 'Stiff-Leg Deadlift', 2, '6–8', null, 3),
  (2, 'legs-a', 'db-shrugs', 'DB Shrugs', 2, '6–10', null, 4),
  (2, 'legs-a', 'cable-wrist-curl', 'Cable Wrist Curl', 3, '10–15', null, 5),
  (2, 'push-b', 'incline-db-press', 'Incline Dumbbell Press', 2, '6–8', null, 1),
  (2, 'push-b', 'recline-biceps-curl', 'Recline Biceps Curl', 3, '6–8', null, 2),
  (2, 'push-b', 'machine-flat-press', 'Flat Machine Press', 2, '6–8', null, 3),
  (2, 'push-b', 'single-leg-extension', 'Single-Leg Extension', 3, '8–12', null, 4),
  (2, 'push-b', 'lateral-raise', 'Lateral Raise', 3, '10–15', null, 5),
  (2, 'pull-b', 'wide-grip-lat-pulldown', 'Wide-Grip Lat Pulldown', 3, '6–8', null, 1),
  (2, 'pull-b', 'db-shoulder-press', 'DB Shoulder Press', 2, '6–8', null, 2),
  (2, 'pull-b', 'lying-triceps-pushdown', 'Lying-on-Bench Triceps Pushdown', 3, '6–8', null, 3),
  (2, 'pull-b', 'chest-supported-row', 'Chest-Supported Row', 2, '6–8', 'Kelso Shrugs: Immediately after technical failure on the final chest-supported row set of both Pull days.', 4),
  (2, 'pull-b', 'leg-curl', 'Leg Curl', 3, '8–12', null, 5),
  (2, 'pull-b', 'reverse-pec-deck', 'Reverse Pec Deck Fly', 2, '10–15', null, 6)
on conflict (version, day_key, exercise_id) do update set
  exercise_name = excluded.exercise_name,
  prescribed_sets = excluded.prescribed_sets,
  rep_range = excluded.rep_range,
  finisher = excluded.finisher,
  sort_order = excluded.sort_order;

-- Keep the atomic sync path aligned with the catalog order metadata.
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
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if jsonb_typeof(p_sets) <> 'array' then raise exception 'p_sets must be a JSON array' using errcode = '22023'; end if;
  insert into public.workout_sessions (id, user_id, day_key, template_version, started_at, completed_at, status, notes, updated_at)
  values (p_session_id, auth.uid(), p_day_key, p_template_version, p_started_at, p_completed_at, 'completed', p_notes, now())
  on conflict (id) do update set
    day_key = excluded.day_key, template_version = excluded.template_version, started_at = excluded.started_at,
    completed_at = excluded.completed_at, status = excluded.status, notes = excluded.notes, updated_at = now()
  where public.workout_sessions.user_id = auth.uid()
  returning * into saved_session;
  if saved_session.id is null then raise exception 'Workout does not belong to the authenticated user' using errcode = '42501'; end if;
  delete from public.workout_sets where session_id = p_session_id and user_id = auth.uid();
  insert into public.workout_sets (
    session_id, user_id, exercise_id, exercise_name, prescribed_sets, exercise_order,
    set_number, weight, repetitions, actual_rir, completed
  )
  select p_session_id, auth.uid(), item.exercise_id, item.exercise_name, item.prescribed_sets, item.exercise_order,
    item.set_number, item.weight, item.repetitions, item.actual_rir, item.completed
  from jsonb_to_recordset(p_sets) as item(
    exercise_id text, exercise_name text, prescribed_sets integer, exercise_order integer,
    set_number integer, weight numeric, repetitions integer, actual_rir numeric, completed boolean
  );
  return saved_session;
end;
$$;

revoke all on function public.save_workout(uuid, text, integer, timestamptz, timestamptz, text, jsonb) from public, anon;
grant execute on function public.save_workout(uuid, text, integer, timestamptz, timestamptz, text, jsonb) to authenticated;

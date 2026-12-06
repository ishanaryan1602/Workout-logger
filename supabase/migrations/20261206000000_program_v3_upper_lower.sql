-- Program version 3: Upper / Lower / Accessory split, active from 2026-12-06.
-- Additive only: versions 1 and 2, existing sessions and set history are untouched.

-- Allow the new day keys. Every existing row already satisfies the wider list.
do $$
declare c record;
begin
  for c in
    select conrelid::regclass as tbl, conname
    from pg_constraint
    where contype = 'c'
      and conrelid in ('public.workout_sessions'::regclass, 'public.workout_program_days'::regclass)
      and pg_get_constraintdef(oid) ilike '%day_key%'
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;

alter table public.workout_sessions
  add constraint workout_sessions_day_key_check check (day_key in (
    'push-a', 'pull-a', 'legs-a', 'push-b', 'pull-b', 'legs-b',
    'upper-a', 'lower-a', 'upper-b', 'lower-b', 'accessory'));
alter table public.workout_program_days
  add constraint workout_program_days_day_key_check check (day_key in (
    'push-a', 'pull-a', 'legs-a', 'push-b', 'pull-b', 'legs-b',
    'upper-a', 'lower-a', 'upper-b', 'lower-b', 'accessory'));

-- Catalog row for the recline curl (v2's recline-biceps-curl history keeps its id).
insert into public.exercises (id, name, description, body_part, category, difficulty, mechanic, force, equipment, met, primary_muscles, secondary_muscles)
values (
  'recline-curl', 'Recline Curl',
  'Sit facing away from the preacher bench pad with your back supported against it. Hold a dumbbell in each hand with your palms facing forward and let your arms hang slightly behind your torso. Curl the dumbbells by bending your elbows, then lower them under control while keeping your upper arms steady.',
  'Biceps', 'Strength', 'Beginner', 'Isolation', 'Pull',
  array['Dumbbells', 'Preacher Bench'], null,
  array['Biceps Brachii'], array['Brachialis', 'Brachioradialis']
) on conflict (id) do nothing;

insert into public.workout_program_versions (version, name, effective_from, duration_weeks)
values (3, 'UL Hybrid', '2026-12-06', 16)
on conflict (version) do update set name = excluded.name, effective_from = excluded.effective_from;

insert into public.workout_program_days (version, day_key, label, weekday, is_rest_day, sort_order)
values
  (3, 'upper-a', 'Upper', 1, false, 1),
  (3, 'lower-a', 'Lower A', 2, false, 2),
  (3, 'upper-b', 'Upper', 4, false, 3),
  (3, 'lower-b', 'Lower B', 5, false, 4),
  (3, 'accessory', 'Accessory', 6, false, 5)
on conflict (version, day_key) do nothing;

-- Reused exercise ids copy their catalog link from the earlier versions; new ones
-- are matched by name (left unlinked when the catalog has no such row yet).
insert into public.workout_program_exercises (version, day_key, exercise_id, exercise_name, prescribed_sets, rep_range, finisher, sort_order, repdb_exercise_id)
select 3, v.day_key, v.exercise_id, v.exercise_name, v.sets, null, v.finisher, v.sort_order,
  coalesce(v.link, (
    select p.repdb_exercise_id from public.workout_program_exercises p
    where p.exercise_id = v.exercise_id and p.version < 3 and p.repdb_exercise_id is not null limit 1))
from (values
  ('upper-a', 'incline-db-press', 'Incline Dumbbell Press', 3, 1, null::text, null::text),
  ('upper-a', 'chest-supported-row', 'Chest-Supported Row', 3, 2, 'Kelso Shrugs: Immediately after technical failure on the final chest-supported row set of both Upper days.', null),
  ('upper-a', 'pec-deck-fly', 'Pec Deck Fly', 2, 3, null, (select id from public.exercises where id = 'pec-deck' or lower(name) = 'pec deck' limit 1)),
  ('upper-a', 'wide-grip-lat-pulldown', 'Wide-Grip Lat Pulldown', 2, 4, null, null),
  ('upper-a', 'cuffed-cable-lateral-raise', 'Cuffed Cable Lateral Raise', 3, 5, null, (select id from public.exercises where id = 'cable-lateral-raise' limit 1)),
  ('upper-a', 'reverse-pec-deck', 'Reverse Pec Deck Fly', 2, 6, null, null),
  ('upper-b', 'incline-db-press', 'Incline Dumbbell Press', 3, 1, null, null),
  ('upper-b', 'chest-supported-row', 'Chest-Supported Row', 3, 2, 'Kelso Shrugs: Immediately after technical failure on the final chest-supported row set of both Upper days.', null),
  ('upper-b', 'pec-deck-fly', 'Pec Deck Fly', 2, 3, null, (select id from public.exercises where id = 'pec-deck' or lower(name) = 'pec deck' limit 1)),
  ('upper-b', 'wide-grip-lat-pulldown', 'Wide-Grip Lat Pulldown', 2, 4, null, null),
  ('upper-b', 'cuffed-cable-lateral-raise', 'Cuffed Cable Lateral Raise', 3, 5, null, (select id from public.exercises where id = 'cable-lateral-raise' limit 1)),
  ('upper-b', 'reverse-pec-deck', 'Reverse Pec Deck Fly', 2, 6, null, null),
  ('lower-a', 'single-leg-extension', 'Single-Leg Extension', 3, 1, null, null),
  ('lower-a', 'leg-press', 'Leg Press', 2, 3, null, null),
  ('lower-a', 'leg-curl', 'Leg Curl', 3, 4, null, null),
  ('lower-a', 'recline-biceps-curl', 'Recline Curl', 3, 5, null, 'recline-curl'),
  ('lower-a', 'lying-triceps-pushdown', 'Lying-on-Bench Triceps Pushdown', 3, 6, null, null),
  ('lower-b', 'leg-curl', 'Leg Curl', 3, 1, null, null),
  ('lower-b', 'stiff-leg-deadlift', 'Stiff-Leg Deadlift', 2, 2, null, null),
  ('lower-b', 'single-leg-extension', 'Single-Leg Extension', 3, 3, null, null),
  ('lower-b', 'recline-biceps-curl', 'Recline Curl', 3, 5, null, 'recline-curl'),
  ('lower-b', 'overhead-cable-triceps-extension', 'Cable Overhead Triceps Extension', 3, 6, null, (select id from public.exercises where lower(name) in ('cable overhead tricep extension', 'cable overhead triceps extension') limit 1)),
  ('accessory', 'wide-grip-lat-pulldown', 'Wide-Grip Lat Pulldown', 3, 1, null, null),
  ('accessory', 'incline-db-press', 'Incline Dumbbell Press', 2, 2, null, null),
  ('accessory', 'recline-biceps-curl', 'Recline Curl', 1, 3, null, 'recline-curl'),
  ('accessory', 'overhead-cable-triceps-extension', 'Cable Overhead Triceps Extension', 1, 4, null, (select id from public.exercises where lower(name) in ('cable overhead tricep extension', 'cable overhead triceps extension') limit 1)),
  ('accessory', 'reverse-curl', 'Reverse Curl', 3, 5, null, null),
  ('accessory', 'cable-wrist-curl', 'Cable Wrist Curl', 2, 6, null, null),
  ('accessory', 'machine-seated-crunch', 'Machine Seated Crunch', 3, 7, null, (select id from public.exercises where lower(name) = 'machine seated crunch' limit 1))
) as v(day_key, exercise_id, exercise_name, sets, sort_order, finisher, link)
on conflict (version, day_key, exercise_id) do nothing;

-- Program v3 (UL Hybrid) revision: new sets, order and exercises per day.
-- Only plan rows change. workout_sessions / workout_sets keep their snapshots, and
-- unchanged exercise ids keep history linked. Days and weekdays are unchanged.

begin;

create temporary table v3_plan (day_key text, exercise_id text, exercise_name text, sets int, sort_order int, link text) on commit drop;
insert into v3_plan values
  ('upper-a', 'incline-db-press', 'Incline Dumbbell Press', 2, 1, null),
  ('upper-a', 'chest-supported-row', 'Chest-Supported Row', 2, 2, null),
  ('upper-a', 'pec-deck-fly', 'Pec Deck Fly', 2, 3, null),
  ('upper-a', 'wide-grip-lat-pulldown', 'Wide-Grip Lat Pulldown', 3, 4, null),
  ('upper-a', 'cuffed-cable-lateral-raise', 'Cuffed Cable Lateral Raise', 3, 5, null),
  ('upper-a', 'reverse-pec-deck', 'Reverse Pec Deck Fly', 2, 6, null),
  ('upper-a', 'db-shrugs', 'DB Shrugs', 1, 7, 'db-shrug'),
  ('lower-a', 'single-leg-extension', 'Single-Leg Extension', 3, 1, null),
  ('lower-a', 'leg-press', 'Leg Press', 2, 2, null),
  ('lower-a', 'leg-curl', 'Leg Curl', 3, 3, null),
  ('lower-a', 'hip-thrust', 'Barbell Hip Thrust', 1, 4, 'hip-thrust'),
  ('lower-a', 'recline-biceps-curl', 'Recline Curl', 2, 5, null),
  ('lower-a', 'lying-triceps-pushdown', 'Lying-on-Bench Triceps Pushdown', 2, 6, null),
  ('lower-a', 'cable-wrist-curl', 'Cable Wrist Curl', 2, 7, null),
  ('lower-b', 'leg-curl', 'Leg Curl', 3, 1, null),
  ('lower-b', 'stiff-leg-deadlift', 'Stiff-Leg Deadlift', 2, 2, null),
  ('lower-b', 'single-leg-extension', 'Single-Leg Extension', 3, 3, null),
  ('lower-b', 'hip-thrust', 'Barbell Hip Thrust', 1, 4, 'hip-thrust'),
  ('lower-b', 'recline-biceps-curl', 'Recline Curl', 2, 5, null),
  ('lower-b', 'overhead-cable-triceps-extension', 'Cable Overhead Triceps Extension', 2, 6, null),
  ('lower-b', 'machine-seated-crunch', 'Machine Seated Crunch', 3, 7, 'machine-seated-crunch'),
  ('accessory', 'wide-grip-lat-pulldown', 'Wide-Grip Lat Pulldown', 1, 1, null),
  ('accessory', 'incline-db-press', 'Incline Dumbbell Press', 2, 2, null),
  ('accessory', 'chest-supported-row', 'Chest-Supported Row', 2, 3, null),
  ('accessory', 'recline-biceps-curl', 'Recline Curl', 2, 4, null),
  ('accessory', 'overhead-cable-triceps-extension', 'Cable Overhead Triceps Extension', 2, 5, null),
  ('accessory', 'reverse-curl', 'Reverse Curl', 3, 6, null),
  ('accessory', 'cable-wrist-curl', 'Cable Wrist Curl', 2, 7, null),
  ('accessory', 'hip-thrust', 'Barbell Hip Thrust', 1, 8, 'hip-thrust');

delete from public.workout_program_exercises p
where p.version = 3
  and not exists (select 1 from v3_plan v where v.day_key = p.day_key and v.exercise_id = p.exercise_id);

-- unique (version, day_key, sort_order) is not deferrable: park old positions first.
update public.workout_program_exercises set sort_order = sort_order + 100 where version = 3;

-- Catalog link: explicit, else copied from any earlier row with the same exercise id.
-- Kelso finisher on chest-supported-row is kept as-is on Upper (already present).
insert into public.workout_program_exercises (version, day_key, exercise_id, exercise_name, prescribed_sets, rep_range, finisher, sort_order, repdb_exercise_id)
select 3, v.day_key, v.exercise_id, v.exercise_name, v.sets, null, null, v.sort_order,
  coalesce((select id from public.exercises where id = v.link), (
    select p.repdb_exercise_id from public.workout_program_exercises p
    where p.exercise_id = v.exercise_id and p.repdb_exercise_id is not null limit 1))
from v3_plan v
on conflict (version, day_key, exercise_id) do update
  set prescribed_sets = excluded.prescribed_sets,
      sort_order = excluded.sort_order,
      exercise_name = excluded.exercise_name;

commit;

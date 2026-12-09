-- Push day: Flat Machine Press, Incline Cable Fly, DB Shoulder Press (replaces Incline DB Press).

insert into public.exercises (id, name, description, body_part, "force", primary_muscles, secondary_muscles)
values (
  'incline_cable_fly',
  'Incline Cable Fly',
  'Perform a cable fly on an inclined bench, bringing the arms together in an upward arc to emphasize the upper chest.',
  'chest',
  'push',
  array['clavicular_pectoralis_major'],
  array['sternocostal_pectoralis_major', 'anterior_deltoids']
)
on conflict (id) do nothing;

-- Order matters: sort_order is unique per (version, day_key).
delete from public.workout_program_exercises
where version = 1 and day_key = 'push-a' and exercise_id = 'incline-db-press';

update public.workout_program_exercises
set sort_order = 1
where version = 1 and day_key = 'push-a' and exercise_id = 'machine-flat-press';

insert into public.workout_program_exercises
  (version, day_key, exercise_id, exercise_name, prescribed_sets, rep_range, sort_order, repdb_exercise_id, unit)
values
  (1, 'push-a', 'incline-cable-fly', 'Incline Cable Fly', 2, '6–8', 2, 'incline_cable_fly', 'kg');

-- Group rows and pulldowns under "back"; shrugs under "traps".
update public.exercises
set body_part = 'back', updated_at = now()
where id in ('chest_supported_row', 'lat_pulldown', 'close_grip_row');

update public.exercises
set body_part = 'traps', updated_at = now()
where id = 'dumbbell_shrugs';

-- Check: expect 20 exercises, 32 linked program rows, 3 back, 1 traps, 10 distinct body parts
select
  (select count(*) from public.exercises) as exercises,
  (select count(*) from public.workout_program_exercises p join public.exercises e on e.id = p.repdb_exercise_id) as linked,
  (select count(*) from public.exercises where body_part = 'back') as back,
  (select count(*) from public.exercises where body_part = 'traps') as traps,
  (select count(distinct body_part) from public.exercises) as body_parts;

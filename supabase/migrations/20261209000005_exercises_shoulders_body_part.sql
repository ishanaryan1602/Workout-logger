-- Group the three delt exercises under one "shoulders" body part.
update public.exercises
set body_part = 'shoulders', updated_at = now()
where id in ('dumbbell_shoulder_press', 'lateral_raise', 'reverse_pec_deck');

-- Check: expect 20 exercises, 32 linked program rows, 3 shoulders, 11 distinct body parts
select
  (select count(*) from public.exercises) as exercises,
  (select count(*) from public.workout_program_exercises p join public.exercises e on e.id = p.repdb_exercise_id) as linked,
  (select count(*) from public.exercises where body_part = 'shoulders') as shoulders,
  (select count(distinct body_part) from public.exercises) as body_parts;

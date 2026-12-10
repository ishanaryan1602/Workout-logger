-- Upper day: replace DB Shrugs with 1 set Hammer Curl + 1 set Triceps Pushdown.
delete from public.workout_program_exercises
where version = 1 and day_key = 'upper-a' and exercise_id = 'db-shrugs';

insert into public.workout_program_exercises
  (version, day_key, exercise_id, exercise_name, prescribed_sets, rep_range, sort_order, repdb_exercise_id, unit)
values
  (1, 'upper-a', 'hammer-curl',            'Hammer Curl',      1, '6–8', 7, 'hammer_curl',      'kg'),
  (1, 'upper-a', 'lying-triceps-pushdown', 'Triceps Pushdown', 1, '6–8', 8, 'triceps_pushdown', 'kg');

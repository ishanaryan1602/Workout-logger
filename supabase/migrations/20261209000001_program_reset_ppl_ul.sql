-- Program reset (2026-12-09): all earlier program versions and workout history were
-- deleted by hand; this is now the only program, as version 1.
-- Mon Push, Tue Pull, Wed Legs, Thu rest, Fri Upper, Sat Lower, Sun rest. 2 sets, 6–8 reps.
-- Exercise ids reuse earlier ids so personal_records stay linked.

begin;

delete from public.workout_program_versions;

insert into public.workout_program_versions (version, name, effective_from, duration_weeks)
values (1, 'PPL + Upper/Lower', '2026-12-07', 16);

insert into public.workout_program_days (version, day_key, label, weekday, is_rest_day, sort_order) values
  (1, 'push-a',  'Push',  1, false, 1),
  (1, 'pull-a',  'Pull',  2, false, 2),
  (1, 'legs-a',  'Legs',  3, false, 3),
  (1, 'upper-a', 'Upper', 5, false, 4),
  (1, 'lower-a', 'Lower', 6, false, 5);

insert into public.workout_program_schedule (version, weekday, day_key)
select version, weekday, day_key from public.workout_program_days where version = 1;

insert into public.workout_program_exercises
  (version, day_key, exercise_id, exercise_name, prescribed_sets, rep_range, sort_order, repdb_exercise_id, unit)
select 1, day_key, exercise_id, exercise_name, 2, '6–8', sort_order, repdb_exercise_id, unit
from (values
  ('push-a',  'incline-db-press',                 'Incline Dumbbell Press',            1, 'incline-db-press',                'kg'),
  ('push-a',  'machine-flat-press',               'Flat Machine Press',                2, 'chest-press-machine',             'kg'),
  ('push-a',  'db-shoulder-press',                'DB Shoulder Press',                 3, 'dumbbell-shoulder-press',         'kg'),
  ('push-a',  'lateral-raise',                    'Lateral Raise',                     4, 'lateral-raise',                   'kg'),
  ('push-a',  'overhead-cable-triceps-extension', 'Cable Overhead Triceps Extension',  5, 'cable-overhead-tricep-extension',  'kg'),
  ('push-a',  'lying-triceps-pushdown',           'Triceps Pushdown',                  6, 'tricep-pushdown',                 'kg'),
  ('pull-a',  'chest-supported-row',              'Chest-Supported Row',               1, 'chest-supported-machine-row',     'plates'),
  ('pull-a',  'wide-grip-lat-pulldown',           'Lat Pulldown',                      2, 'lat-pulldown',                    'kg'),
  ('pull-a',  'close-grip-row',                   'Close-Grip Row',                    3, 'seated-cable-row',                'kg'),
  ('pull-a',  'recline-biceps-curl',              'Recline Curl',                      4, 'incline-db-curl',                 'kg'),
  ('pull-a',  'hammer-curl',                      'Hammer Curl',                       5, 'hammer-curl',                     'kg'),
  ('pull-a',  'reverse-pec-deck',                 'Reverse Pec Deck',                  6, 'machine-reverse-fly',             'kg'),
  ('legs-a',  'leg-press',                        'Leg Press',                         1, 'leg-press',                       'kg'),
  ('legs-a',  'leg-extension',                    'Leg Extension',                     2, 'leg-extension',                   'kg'),
  ('legs-a',  'leg-curl',                         'Leg Curl',                          3, 'leg-curl',                        'kg'),
  ('legs-a',  'lateral-raise',                    'Lateral Raise',                     4, 'lateral-raise',                   'kg'),
  ('legs-a',  'cable-wrist-curl',                 'Cable Wrist Curl',                  5, 'cable-wrist-curl',                'kg'),
  ('legs-a',  'machine-seated-crunch',            'Machine Crunch',                    6, 'machine-seated-crunch',           'kg'),
  ('upper-a', 'incline-db-press',                 'Incline Dumbbell Press',            1, 'incline-db-press',                'kg'),
  ('upper-a', 'wide-grip-lat-pulldown',           'Lat Pulldown',                      2, 'lat-pulldown',                    'kg'),
  ('upper-a', 'chest-supported-row',              'Chest-Supported Row',               3, 'chest-supported-machine-row',     'plates'),
  ('upper-a', 'pec-deck-fly',                     'Pec Deck Fly',                      4, 'pec-deck',                        'kg'),
  ('upper-a', 'recline-biceps-curl',              'Recline Curl',                      5, 'incline-db-curl',                 'kg'),
  ('upper-a', 'overhead-cable-triceps-extension', 'Cable Overhead Triceps Extension',  6, 'cable-overhead-tricep-extension',  'kg'),
  ('upper-a', 'db-shrugs',                        'DB Shrugs',                         7, 'db-shrug',                        'kg'),
  ('lower-a', 'stiff-leg-deadlift',               'Stiff-Leg Deadlift',                1, 'stiff-leg-deadlift',              'kg'),
  ('lower-a', 'leg-curl',                         'Leg Curl',                          2, 'leg-curl',                        'kg'),
  ('lower-a', 'leg-extension',                    'Leg Extension',                     3, 'leg-extension',                   'kg'),
  ('lower-a', 'lateral-raise',                    'Lateral Raise',                     4, 'lateral-raise',                   'kg'),
  ('lower-a', 'reverse-pec-deck',                 'Reverse Pec Deck',                  5, 'machine-reverse-fly',             'kg'),
  ('lower-a', 'cable-wrist-curl',                 'Cable Wrist Curl',                  6, 'cable-wrist-curl',                'kg'),
  ('lower-a', 'machine-seated-crunch',            'Machine Crunch',                    7, 'machine-seated-crunch',           'kg')
) as plan(day_key, exercise_id, exercise_name, sort_order, repdb_exercise_id, unit);

commit;

-- Check: expect 1 version, 5 days, 5 schedule rows, 32 exercises, 64 sets
select
  (select count(*) from public.workout_program_versions) as versions,
  (select count(*) from public.workout_program_days) as days,
  (select count(*) from public.workout_program_schedule) as schedule,
  (select count(*) from public.workout_program_exercises) as exercises,
  (select sum(prescribed_sets) from public.workout_program_exercises) as sets;

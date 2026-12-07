-- Per-exercise weight unit (kg or machine plates). Additive: every existing row
-- defaults to kg; logged set numbers are untouched, only their label changes.
alter table public.workout_program_exercises
  add column if not exists unit text not null default 'kg' check (unit in ('kg', 'plates'));

update public.workout_program_exercises set unit = 'plates'
where version = 3 and exercise_id = 'chest-supported-row';

-- Also restore the catalog link lost when the crunch moved to Lower B.
update public.workout_program_exercises set repdb_exercise_id = 'machine-seated-crunch'
where version = 3 and exercise_id = 'machine-seated-crunch';

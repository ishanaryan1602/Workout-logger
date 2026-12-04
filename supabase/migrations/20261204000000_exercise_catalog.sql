-- RepDB exercise catalog (https://exercise-dataset.com/).
-- Stores core exercise metadata excluding images, tips, and instructions.
-- Historical workout_sets snapshots remain unchanged; workout_program_exercises
-- gains an optional nullable link to public.exercises.

create table if not exists public.exercises (
  id text primary key,
  name text not null,
  description text,
  body_part text,
  category text,
  difficulty text,
  mechanic text,
  force text,
  equipment text[] not null default '{}',
  met numeric,
  primary_muscles text[] not null default '{}',
  secondary_muscles text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.workout_program_exercises
  add column if not exists repdb_exercise_id text references public.exercises(id) on delete set null;

create index if not exists exercises_body_part_idx
  on public.exercises (body_part);

create index if not exists exercises_category_idx
  on public.exercises (category);

create index if not exists exercises_difficulty_idx
  on public.exercises (difficulty);

create index if not exists exercises_mechanic_idx
  on public.exercises (mechanic);

create index if not exists exercises_force_idx
  on public.exercises (force);

create index if not exists exercises_equipment_gin_idx
  on public.exercises using gin (equipment);

create index if not exists exercises_primary_muscles_gin_idx
  on public.exercises using gin (primary_muscles);

alter table public.exercises enable row level security;

drop policy if exists "Authenticated users read exercises" on public.exercises;
create policy "Authenticated users read exercises"
  on public.exercises for select to authenticated using (true);

revoke all on public.exercises from anon;
grant select on public.exercises to authenticated;

-- FORM Supabase Schema (PostgreSQL + Row Level Security)
-- Run this in your Supabase Dashboard -> SQL Editor.

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day_key text not null check (day_key in ('push-a', 'pull-a', 'legs-a', 'push-b', 'pull-b', 'legs-b')),
  template_version integer not null default 1,
  started_at timestamptz not null,
  completed_at timestamptz,
  status text not null default 'completed',
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workout_sessions_user_started_idx
  on public.workout_sessions (user_id, started_at desc);

create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id text not null,
  exercise_name text not null,
  prescribed_sets integer not null check (prescribed_sets > 0),
  set_number integer not null check (set_number > 0),
  weight numeric(6,2) not null check (weight >= 0),
  repetitions integer not null check (repetitions >= 0),
  actual_rir numeric(3,1) check (actual_rir >= 0 and actual_rir <= 10),
  completed boolean not null default true
);

create index if not exists workout_sets_session_idx
  on public.workout_sets (session_id, exercise_id, set_number);

create table if not exists public.measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_at timestamptz not null,
  measured_date date generated always as ((measured_at at time zone 'UTC')::date) stored,
  body_weight_kg numeric(5,2) check (body_weight_kg > 0),
  left_arm_cm numeric(5,2) check (left_arm_cm > 0),
  right_arm_cm numeric(5,2) check (right_arm_cm > 0),
  chest_cm numeric(5,2) check (chest_cm > 0),
  waist_cm numeric(5,2) check (waist_cm > 0),
  shoulders_cm numeric(5,2) check (shoulders_cm > 0),
  left_thigh_cm numeric(5,2) check (left_thigh_cm > 0),
  right_thigh_cm numeric(5,2) check (right_thigh_cm > 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint measurements_user_day_unique unique (user_id, measured_date)
);

create index if not exists measurements_user_measured_idx
  on public.measurements (user_id, measured_at desc);

alter table public.workout_sessions enable row level security;
alter table public.workout_sets enable row level security;
alter table public.measurements enable row level security;

drop policy if exists "Users manage own workout_sessions" on public.workout_sessions;
create policy "Users manage own workout_sessions"
  on public.workout_sessions
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own workout_sets" on public.workout_sets;
create policy "Users manage own workout_sets"
  on public.workout_sets
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own measurements" on public.measurements;
create policy "Users manage own measurements"
  on public.measurements
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Personal records snapshot: one row per user + exercise, kept independent of workout_sets
-- so PRs survive if sessions are edited or deleted.
create table if not exists public.personal_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id text not null,
  exercise_name text not null,
  weight numeric(6,2) not null check (weight > 0),
  repetitions integer not null check (repetitions > 0),
  achieved_on date not null,
  estimated_1rm numeric(7,2) check (estimated_1rm > 0),
  estimated_1rm_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, exercise_id)
);

alter table public.personal_records enable row level security;

drop policy if exists "Users manage own personal_records" on public.personal_records;
create policy "Users manage own personal_records"
  on public.personal_records
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on public.personal_records from anon;
grant select, insert, update, delete on table public.personal_records to authenticated;

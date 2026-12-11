-- Stage 1 of per-user programs: every program row belongs to one user, and each user
-- only sees and edits their own. Existing program is assigned to the account that owns
-- the logged sessions (the only account when this was written). New users start with none.
-- Also lifts the fixed day_key lists so users can name their own days.
-- Sessions keep (user_id, template_version), so old history still points at its version.

begin;

-- 1. Owner column, backfilled to the existing user, then required.
alter table public.workout_program_versions add column user_id uuid references auth.users(id) on delete cascade default auth.uid();
alter table public.workout_program_days      add column user_id uuid references auth.users(id) on delete cascade default auth.uid();
alter table public.workout_program_exercises add column user_id uuid references auth.users(id) on delete cascade default auth.uid();
alter table public.workout_program_schedule  add column user_id uuid references auth.users(id) on delete cascade default auth.uid();

do $$
declare owner uuid := coalesce(
  (select user_id from public.workout_sessions order by started_at limit 1),
  (select id from auth.users order by created_at limit 1));
begin
  if owner is null then raise exception 'No user to assign the existing program to'; end if;
  update public.workout_program_versions set user_id = owner;
  update public.workout_program_days set user_id = owner;
  update public.workout_program_exercises set user_id = owner;
  update public.workout_program_schedule set user_id = owner;
end $$;

alter table public.workout_program_versions alter column user_id set not null;
alter table public.workout_program_days      alter column user_id set not null;
alter table public.workout_program_exercises alter column user_id set not null;
alter table public.workout_program_schedule  alter column user_id set not null;

-- 2. Re-key: drop child links first, then the old primary keys, then rebuild with user_id.
alter table public.workout_program_schedule  drop constraint workout_program_schedule_version_day_key_fkey;
alter table public.workout_program_exercises drop constraint workout_program_exercises_version_day_key_fkey;
alter table public.workout_program_days      drop constraint workout_program_days_version_fkey;

alter table public.workout_program_schedule  drop constraint workout_program_schedule_pkey;
alter table public.workout_program_exercises drop constraint workout_program_exercises_pkey;
alter table public.workout_program_exercises drop constraint workout_program_exercises_version_day_key_sort_order_key;
alter table public.workout_program_days      drop constraint workout_program_days_pkey;
alter table public.workout_program_days      drop constraint workout_program_days_version_weekday_key;
alter table public.workout_program_versions  drop constraint workout_program_versions_pkey;
alter table public.workout_program_versions  drop constraint workout_program_versions_effective_from_key;

alter table public.workout_program_versions  add primary key (user_id, version);
alter table public.workout_program_versions  add unique (user_id, effective_from);

alter table public.workout_program_days add primary key (user_id, version, day_key);
alter table public.workout_program_days add unique (user_id, version, weekday);
alter table public.workout_program_days add foreign key (user_id, version)
  references public.workout_program_versions(user_id, version) on delete cascade;

alter table public.workout_program_exercises add primary key (user_id, version, day_key, exercise_id);
alter table public.workout_program_exercises add unique (user_id, version, day_key, sort_order);
alter table public.workout_program_exercises add foreign key (user_id, version, day_key)
  references public.workout_program_days(user_id, version, day_key) on delete cascade;

alter table public.workout_program_schedule add primary key (user_id, version, weekday);
alter table public.workout_program_schedule add foreign key (user_id, version, day_key)
  references public.workout_program_days(user_id, version, day_key) on delete cascade;

-- 3. Users name their own days.
alter table public.workout_program_days drop constraint workout_program_days_day_key_check;
alter table public.workout_sessions     drop constraint workout_sessions_day_key_check;

-- 4. Each user reads and writes only their own program.
drop policy "Authenticated users read workout program versions"  on public.workout_program_versions;
drop policy "Authenticated users read workout program days"      on public.workout_program_days;
drop policy "Authenticated users read workout program exercises" on public.workout_program_exercises;
drop policy "Authenticated users read workout program schedule"  on public.workout_program_schedule;

create policy "Users manage own program versions" on public.workout_program_versions
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own program days" on public.workout_program_days
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own program exercises" on public.workout_program_exercises
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own program schedule" on public.workout_program_schedule
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on
  public.workout_program_versions, public.workout_program_days,
  public.workout_program_exercises, public.workout_program_schedule to authenticated;

commit;

-- Check: expect your program intact under your user_id.
select (select count(*) from public.workout_program_versions) versions,
       (select count(*) from public.workout_program_days) days,
       (select count(*) from public.workout_program_exercises) exercises;

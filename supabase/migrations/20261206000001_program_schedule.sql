-- Let one program day run on several weekdays (Upper on Monday and Thursday).
-- Additive for v1/v2: their weekdays are copied into the new table unchanged.

create table if not exists public.workout_program_schedule (
  version integer not null,
  weekday smallint not null check (weekday between 0 and 6),
  day_key text not null,
  primary key (version, weekday),
  foreign key (version, day_key) references public.workout_program_days(version, day_key) on delete cascade
);

alter table public.workout_program_schedule enable row level security;
drop policy if exists "Authenticated users read workout program schedule" on public.workout_program_schedule;
create policy "Authenticated users read workout program schedule"
  on public.workout_program_schedule for select to authenticated using (true);
revoke all on public.workout_program_schedule from anon;
grant select on public.workout_program_schedule to authenticated;

insert into public.workout_program_schedule (version, weekday, day_key)
select version, weekday, day_key from public.workout_program_days where not is_rest_day
on conflict (version, weekday) do nothing;

-- v3: Thursday runs the same Upper day as Monday. Any v3 session already saved
-- under upper-b moves to upper-a first, then the duplicate day is removed.
update public.workout_program_schedule set day_key = 'upper-a' where version = 3 and day_key = 'upper-b';
update public.workout_sessions set day_key = 'upper-a' where template_version = 3 and day_key = 'upper-b';
delete from public.workout_program_days where version = 3 and day_key = 'upper-b';

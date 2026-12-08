-- Drop catalog fields the app no longer reads. Their indexes are dropped with them.
-- Deploy the app version that stops selecting these columns BEFORE running this.
alter table public.exercises
  drop column if exists category,
  drop column if exists difficulty,
  drop column if exists mechanic,
  drop column if exists equipment,
  drop column if exists met;

-- Check: expect id, name, description, body_part, force, primary_muscles, secondary_muscles, created_at, updated_at
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'exercises'
order by ordinal_position;

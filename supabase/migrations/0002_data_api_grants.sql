-- Expose Lift Log tables to signed-in Data API clients.
-- Row-level security policies from 0001 still restrict access to the user's rows.
grant select, insert, update, delete
  on table public.workout_sessions, public.workout_sets, public.measurements
  to authenticated;

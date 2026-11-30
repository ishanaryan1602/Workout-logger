# Database

FORM uses **Supabase PostgreSQL** accessed directly from the browser via `@supabase/supabase-js` and protected by **Row Level Security (RLS)**. Schema migrations live in `supabase/migrations/`. The browser uses Dexie/IndexedDB as a user-scoped cache and durable write queue; PostgreSQL remains authoritative.

Tables:
- `public.workout_sessions`: Stores session metadata (`id`, `user_id`, `day_key`, `template_version`, `started_at`, `completed_at`, `status`, `notes`).
- `public.workout_sets`: Stores logged sets (`id`, `session_id` FK -> `workout_sessions.id` ON DELETE CASCADE, `user_id`, `exercise_id`, `exercise_name`, `prescribed_sets`, `set_number`, `weight`, `repetitions`, `actual_rir`, `completed`) so future template edits never rewrite historical exercise names or prescribed set counts.
- `public.measurements`: Stores physique check-ins (`id`, `user_id`, `measured_at`, generated `measured_date`, `body_weight_kg`, `left_arm_cm`, `right_arm_cm`, `chest_cm`, `waist_cm`, `shoulders_cm`, `left_thigh_cm`, `right_thigh_cm`, `notes`) with a unique constraint on `(user_id, measured_date)` so same-day entries upsert cleanly.

All three tables enforce RLS (`auth.uid() = user_id`) for authenticated users, and `user_id` defaults to `auth.uid()` on insert. Input validation is enforced with Zod in `src/features/workouts/schemas.ts` before Supabase calls.

`public.save_workout` in migration `0003_atomic_workout_save.sql` is an invoker RPC that writes a session and its sets in one transaction. It requires `auth.uid()`, is executable by `authenticated` only, and does not use service-role credentials or bypass RLS.

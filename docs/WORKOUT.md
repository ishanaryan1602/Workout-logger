# Workout templates

Version 1 remains the historical plan. Version 2 starts on **30 November 2026**; sessions dated before that use Version 1 and sessions dated on or after that date use Version 2.

Version 2 runs Monday Push, Tuesday Pull, Wednesday Legs, Friday Push Hybrid, and Saturday Pull Hybrid. Thursday and Sunday are rest days and may include optional low-intensity cardio.

The Version 2 plan is database-owned. Its Legs session uses Stiff-Leg Deadlift and Cable Wrist Curl; the hybrid names and exercise prescriptions are stored in the program catalog migration.

### Active workouts on the dashboard

On mobile, switch on **I’m working out** to open the selected workout on the
dashboard, or tap the scheduled workout card to start that split. The picker
shows Push, Pull, Leg A, and Leg B. The
account-scoped IndexedDB draft holds confirmed sets and can be resumed on the
same device. Weight and reps from the latest completed workout for each exercise
appear only as placeholders. A set is saved locally once both weight and reps are
typed; editing replaces it and clearing a box removes it. The status pill shows
a spinner while saving. A half-filled row blocks finishing.

**Finish workout** adds the completed session and its sync-queue entry in the
same IndexedDB transaction that removes the draft. Supabase receives the
finished session through the existing atomic save and retry queue. The mobile
logger keeps **Finish workout**, **Resume workout**, and **Discard draft** in
one swipeable footer. At the end of the exercise list, dotted branches connect
**Resume workout** and **Discard draft** to **Finish workout**. Turning off the
workout switch slides the floating footer to **Resume workout** and **Discard draft**.
Finished history is available independently of the draft.

Workout sessions store their template version and exercise snapshots, so changing the active plan never rewrites previous workout history.

## Program versions and weekdays

Programs are database-owned (`workout_program_versions`, `workout_program_days`, `workout_program_exercises`). `workout_program_schedule` maps each weekday to a day, so one day can run on several weekdays. Version 3 (UL Hybrid) uses a single `upper-a` day on Monday and Thursday; its sessions, history and charts therefore share one day key. Version 3 starts on 2026-12-06. Versions 1 and 2 are untouched.

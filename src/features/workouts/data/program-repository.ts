import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/config";
import type { ExerciseCatalogRow } from "@/features/exercises/schemas";
import type { DayKey } from "@/types";

export type ProgramExercise = {
  id: string;
  name: string;
  sets: number;
  repRange?: string;
  notes?: string;
  finisher?: string;
  /** Weight label for this exercise; kg when absent. */
  unit?: "kg" | "plates";
  catalog?: ExerciseCatalogRow;
};

export type ProgramDay = {
  dayKey: DayKey;
  label: string;
  weekday: number;
  /** Every weekday this day runs on (Upper: Monday and Thursday). Always includes `weekday`. */
  weekdays: number[];
  isRestDay: boolean;
  sortOrder: number;
  exercises: ProgramExercise[];
};

export type WorkoutProgram = {
  version: number;
  name: string;
  effectiveFrom: string;
  durationWeeks: number;
  days: Record<string, ProgramDay>;
};

type ProgramExerciseRow = {
  exercise_id: string;
  exercise_name: string;
  prescribed_sets: number;
  rep_range: string | null;
  notes: string | null;
  finisher: string | null;
  unit?: "kg" | "plates" | null;
  sort_order: number;
  exercises: ExerciseCatalogRow | ExerciseCatalogRow[] | null;
};

type ProgramDayRow = {
  day_key: DayKey;
  label: string;
  weekday: number;
  is_rest_day: boolean;
  sort_order: number;
  workout_program_exercises: ProgramExerciseRow[] | null;
  workout_program_schedule?: { weekday: number }[] | null;
};

type ProgramVersionRow = {
  version: number;
  name: string;
  effective_from: string;
  duration_weeks: number;
  workout_program_days: ProgramDayRow[] | null;
};

let plansPromise: Promise<WorkoutProgram[]> | undefined;

function mapRows(rows: ProgramVersionRow[]): WorkoutProgram[] {
  return rows.map((row) => ({
    version: row.version,
    name: row.name,
    effectiveFrom: row.effective_from,
    durationWeeks: row.duration_weeks,
    days: Object.fromEntries(
      // A training day with no exercises is not shown anywhere.
      (row.workout_program_days ?? []).filter((day) => day.is_rest_day || day.workout_program_exercises?.length).map((day) => [day.day_key, {
        dayKey: day.day_key,
        label: day.label,
        weekday: day.weekday,
        weekdays: day.workout_program_schedule?.length ? day.workout_program_schedule.map((entry) => entry.weekday).sort((a, b) => a - b) : [day.weekday],
        isRestDay: day.is_rest_day,
        sortOrder: day.sort_order,
        exercises: (day.workout_program_exercises ?? [])
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((exercise) => {
            const catalog = Array.isArray(exercise.exercises)
              ? exercise.exercises[0]
              : exercise.exercises;
            return {
              id: exercise.exercise_id,
              name: catalog?.name ?? exercise.exercise_name,
              sets: exercise.prescribed_sets,
              repRange: exercise.rep_range ?? undefined,
              notes: exercise.notes ?? undefined,
              finisher: exercise.finisher ?? undefined,
              unit: exercise.unit ?? undefined,
              catalog: catalog ?? undefined,
            };
          }),
      }])
    ),
  }));
}

export function clearWorkoutProgramCache() {
  plansPromise = undefined;
}

export async function loadWorkoutPrograms(): Promise<WorkoutProgram[]> {
  // The database is the only source of programs and exercise names.
  if (!isSupabaseConfigured()) return [];
  if (plansPromise) return plansPromise;
  plansPromise = (async () => {
    const exercises = "workout_program_exercises(exercise_id, exercise_name, prescribed_sets, rep_range, notes, finisher, unit, sort_order, exercises(id, name, description, body_part, force, primary_muscles, secondary_muscles))";
    const select = (extra: string) => getSupabaseClient()
      .from("workout_program_versions")
      .select(`version, name, effective_from, duration_weeks, workout_program_days(day_key, label, weekday, is_rest_day, sort_order, ${extra}${exercises})`)
      .order("version", { ascending: true });
    let { data, error } = await select("workout_program_schedule(weekday), ");
    // Database not migrated yet: fall back to one weekday per day.
    if (error) {
      console.error("[FORM] workout_program_schedule embed failed; using one weekday per day", error);
      ({ data, error } = await select(""));
    }
    if (error) throw error;
    return mapRows((data ?? []) as unknown as ProgramVersionRow[]);
  })();
  try {
    return await plansPromise;
  } catch (error) {
    plansPromise = undefined;
    throw error;
  }
}

/** Workout cards: one per distinct session, so a repeated day (e.g. Upper on Mon and Thu) shows once. */
export function distinctProgramDays(program: WorkoutProgram): ProgramDay[] {
  const seen = new Set<string>();
  return Object.values(program.days)
    .filter((day) => !day.isRestDay)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .filter((day) => {
      const signature = `${day.label}|${day.exercises.map((exercise) => `${exercise.id}:${exercise.sets}`).join(",")}`;
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
}

export function programForDate(programs: WorkoutProgram[], date: Date | string): WorkoutProgram | undefined {
  const dateKey = typeof date === "string"
    ? date.slice(0, 10)
    : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return [...programs]
    .filter((program) => program.effectiveFrom <= dateKey)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
}

export function programDayForDate(programs: WorkoutProgram[], date: Date): ProgramDay | undefined {
  const program = programForDate(programs, date);
  return program ? Object.values(program.days).find((day) => day.weekdays.includes(date.getDay()) && !day.isRestDay) : undefined;
}

/** An exercise's weight unit from the newest program that lists it, so past sessions show today's unit. */
export function exerciseUnit(programs: WorkoutProgram[], exerciseId: string): ProgramExercise["unit"] {
  for (const program of [...programs].sort((a, b) => b.version - a.version)) {
    for (const day of Object.values(program.days)) {
      const exercise = day.exercises.find((item) => item.id === exerciseId);
      if (exercise) return exercise.unit;
    }
  }
  return undefined;
}

export function programDay(programs: WorkoutProgram[], version: number, dayKey: string): ProgramDay | undefined {
  return programs.find((program) => program.version === version)?.days[dayKey];
}

const EARLY_WINDOW_DAYS = 3;

/** True when this day was already logged up to 3 days before `candidate` (done early). Same-day logs don't count. */
function doneEarly(done: ReadonlyArray<{ dayKey: string; startedAt: string }>, dayKey: string, candidate: Date) {
  const target = new Date(candidate.getFullYear(), candidate.getMonth(), candidate.getDate()).getTime();
  return done.some((workout) => {
    if (workout.dayKey !== dayKey) return false;
    const started = new Date(workout.startedAt);
    const ago = Math.round((target - new Date(started.getFullYear(), started.getMonth(), started.getDate()).getTime()) / 86400000);
    return ago >= 1 && ago <= EARLY_WINDOW_DAYS;
  });
}

/** Next scheduled day, skipping any already completed early (`done` = completed workouts). */
export function nextProgramDay(programs: WorkoutProgram[], date: Date, done: ReadonlyArray<{ dayKey: string; startedAt: string }> = []): { day: ProgramDay; date: Date; isToday: boolean } | undefined {
  const candidate = new Date(date);
  for (let offset = 0; offset < 8; offset += 1) {
    const day = programDayForDate(programs, candidate);
    if (day && !doneEarly(done, day.dayKey, candidate)) return { day, date: new Date(candidate), isToday: offset === 0 };
    candidate.setDate(candidate.getDate() + 1);
  }
  return undefined;
}

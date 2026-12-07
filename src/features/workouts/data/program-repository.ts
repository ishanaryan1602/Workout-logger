import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/config";
import type { ExerciseCatalogRow } from "@/features/exercises/schemas";
import { VERSION_2_START_DATE, WORKOUT_TEMPLATES } from "./template";
import type { DayKey, LegacyDayKey } from "@/types";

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

function localWorkoutPrograms(): WorkoutProgram[] {
  const schedules: Record<number, Record<LegacyDayKey, number>> = {
    1: {
      "push-a": 1, "pull-a": 2, "legs-a": 3, "push-b": 4, "pull-b": 5, "legs-b": 6,
    },
    2: {
      "push-a": 1, "pull-a": 2, "legs-a": 3, "push-b": 5, "pull-b": 6, "legs-b": 0,
    },
  };

  return ([1, 2] as const).map((version) => ({
    version,
    name: "PPL Hypertrophy",
    effectiveFrom: version === 2 ? VERSION_2_START_DATE : "2020-01-01",
    durationWeeks: 16,
    days: Object.fromEntries(Object.entries(WORKOUT_TEMPLATES[version]).map(([dayKey, template]) => [dayKey, {
      dayKey: dayKey as DayKey,
      label: template.label,
      weekday: schedules[version][dayKey as LegacyDayKey],
      weekdays: [schedules[version][dayKey as LegacyDayKey]],
      isRestDay: false,
      sortOrder: schedules[version][dayKey as LegacyDayKey] || 7,
      exercises: template.exercises.map((exercise) => ({ ...exercise })),
    }])),
  }));
}

function mapRows(rows: ProgramVersionRow[]): WorkoutProgram[] {
  return rows.map((row) => ({
    version: row.version,
    name: row.name,
    effectiveFrom: row.effective_from,
    durationWeeks: row.duration_weeks,
    days: Object.fromEntries(
      (row.workout_program_days ?? []).map((day) => [day.day_key, {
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
  // Keep the planner usable in local/demo mode. Authenticated deployments use
  // the database catalog below, while the static templates remain the source
  // of truth when no Supabase client is configured yet.
  if (!isSupabaseConfigured()) return localWorkoutPrograms();
  if (plansPromise) return plansPromise;
  plansPromise = (async () => {
    const exercises = "workout_program_exercises(exercise_id, exercise_name, prescribed_sets, rep_range, notes, finisher, unit, sort_order, exercises(id, name, description, body_part, category, difficulty, mechanic, force, equipment, met, primary_muscles, secondary_muscles))";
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

export function nextProgramDay(programs: WorkoutProgram[], date: Date): { day: ProgramDay; date: Date; isToday: boolean } | undefined {
  const candidate = new Date(date);
  for (let offset = 0; offset < 8; offset += 1) {
    const day = programDayForDate(programs, candidate);
    if (day) return { day, date: new Date(candidate), isToday: offset === 0 };
    candidate.setDate(candidate.getDate() + 1);
  }
  return undefined;
}

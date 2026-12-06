import type { DayKey, LegacyDayKey } from "@/types";

export type ExerciseTemplate = {
  id: string;
  name: string;
  sets: number;
  notes?: string;
  finisher?: string;
};

export type WorkoutProgramVersion = 1 | 2;

export const VERSION_2_START_DATE = "2026-11-30";

export const KELSO_SHRUGS_FINISHER =
  "Kelso Shrugs: Immediately after technical failure on the final chest-supported row set of both Pull days.";

const VERSION_1_TEMPLATE: Record<LegacyDayKey, { label: string; exercises: ExerciseTemplate[] }> = {
  "push-a": {
    label: "Push workout",
    exercises: [
      { id: "incline-db-press", name: "Incline Dumbbell Press", sets: 2 },
      { id: "recline-biceps-curl", name: "Recline Biceps Curl", sets: 3 },
      { id: "machine-flat-press", name: "Flat Machine Press", sets: 2 },
      { id: "lateral-raise", name: "Lateral Raise", sets: 3 },
      { id: "cable-crunch", name: "Cable Crunch", sets: 3 },
    ],
  },
  "push-b": { label: "Push workout", exercises: [] },
  "pull-a": {
    label: "Pull workout",
    exercises: [
      { id: "wide-grip-lat-pulldown", name: "Wide-Grip Lat Pulldown", sets: 2 },
      { id: "lying-triceps-pushdown", name: "Lying-on-Bench Triceps Pushdown", sets: 3 },
      {
        id: "chest-supported-row",
        name: "Chest-Supported Row",
        sets: 2,
        finisher: KELSO_SHRUGS_FINISHER,
      },
      { id: "single-arm-cable-row", name: "Single-Arm Cable Row", sets: 2 },
      { id: "reverse-pec-deck", name: "Reverse Pec Deck Fly", sets: 2 },
      { id: "reverse-curl", name: "Reverse Curl", sets: 2 },
    ],
  },
  "pull-b": { label: "Pull workout", exercises: [] },
  "legs-a": {
    label: "Leg A workout",
    exercises: [
      { id: "db-shoulder-press", name: "DB Shoulder Press", sets: 2 },
      { id: "leg-press", name: "Leg Press", sets: 2 },
      { id: "leg-curl", name: "Leg Curl", sets: 2 },
      { id: "leg-extension", name: "Leg Extension", sets: 2 },
      { id: "db-shrugs", name: "DB Shrugs", sets: 2 },
      { id: "cable-wrist-curl", name: "Cable Wrist Curl", sets: 2 },
    ],
  },
  "legs-b": {
    label: "Leg B workout",
    exercises: [
      { id: "db-shoulder-press", name: "DB Shoulder Press", sets: 2 },
      { id: "romanian-deadlift", name: "Romanian Deadlift", sets: 2 },
      { id: "leg-extension", name: "Leg Extension", sets: 2 },
      { id: "leg-curl", name: "Leg Curl", sets: 2 },
      { id: "db-shrugs", name: "DB Shrugs", sets: 2 },
      { id: "cable-wrist-curl", name: "Cable Wrist Curl", sets: 2 },
    ],
  },
};

VERSION_1_TEMPLATE["push-b"].exercises = VERSION_1_TEMPLATE["push-a"].exercises.map((exercise) => ({
  ...exercise,
}));
VERSION_1_TEMPLATE["pull-b"].exercises = VERSION_1_TEMPLATE["pull-a"].exercises.map((exercise) => ({
  ...exercise,
}));

const VERSION_2_TEMPLATE: Record<LegacyDayKey, { label: string; exercises: ExerciseTemplate[] }> = {
  "push-a": {
    label: "Push workout",
    exercises: VERSION_1_TEMPLATE["push-a"].exercises,
  },
  "pull-a": {
    label: "Pull workout",
    exercises: [
      { id: "wide-grip-lat-pulldown", name: "Wide-Grip Lat Pulldown", sets: 2 },
      { id: "lying-triceps-pushdown", name: "Lying-on-Bench Triceps Pushdown", sets: 3 },
      { id: "chest-supported-row", name: "Chest-Supported Row", sets: 2, finisher: KELSO_SHRUGS_FINISHER },
      { id: "close-grip-supinated-lat-pulldown", name: "Close-Grip Supinated Lat Pulldown", sets: 2 },
      { id: "reverse-pec-deck", name: "Reverse Pec Deck Fly", sets: 2 },
      { id: "reverse-curl", name: "Reverse Curl", sets: 3 },
    ],
  },
  "legs-a": {
    label: "Legs + Shoulders workout",
    exercises: [
      { id: "db-shoulder-press", name: "DB Shoulder Press", sets: 2 },
      { id: "leg-press", name: "Leg Press", sets: 2 },
      { id: "romanian-deadlift", name: "Romanian Deadlift", sets: 2 },
      { id: "db-shrugs", name: "DB Shrugs", sets: 2 },
      { id: "hip-adduction-machine", name: "Hip Adduction Machine", sets: 1 },
    ],
  },
  "push-b": {
    label: "Push + Quads workout",
    exercises: [
      { id: "incline-db-press", name: "Incline Dumbbell Press", sets: 2 },
      { id: "recline-biceps-curl", name: "Recline Biceps Curl", sets: 3 },
      { id: "machine-flat-press", name: "Flat Machine Press", sets: 2 },
      { id: "single-leg-extension", name: "Single-Leg Extension", sets: 3 },
      { id: "lateral-raise", name: "Lateral Raise", sets: 3 },
    ],
  },
  "pull-b": {
    label: "Pull + Hamstrings + Shoulders workout",
    exercises: [
      { id: "wide-grip-lat-pulldown", name: "Wide-Grip Lat Pulldown", sets: 3 },
      { id: "db-shoulder-press", name: "DB Shoulder Press", sets: 2 },
      { id: "lying-triceps-pushdown", name: "Lying-on-Bench Triceps Pushdown", sets: 3 },
      { id: "chest-supported-row", name: "Chest-Supported Row", sets: 2, finisher: KELSO_SHRUGS_FINISHER },
      { id: "leg-curl", name: "Leg Curl", sets: 3 },
      { id: "reverse-pec-deck", name: "Reverse Pec Deck Fly", sets: 2 },
    ],
  },
  // Kept for old links; Version 2's scheduled Saturday session is pull-b.
  "legs-b": VERSION_1_TEMPLATE["legs-b"],
};

export const WORKOUT_TEMPLATES: Record<WorkoutProgramVersion, Record<LegacyDayKey, { label: string; exercises: ExerciseTemplate[] }>> = {
  1: VERSION_1_TEMPLATE,
  2: VERSION_2_TEMPLATE,
};

// Backwards-compatible alias for callers that explicitly need Version 1.
export const WORKOUT_TEMPLATE = VERSION_1_TEMPLATE;

export function getWorkoutTemplate(version: WorkoutProgramVersion) {
  return WORKOUT_TEMPLATES[version];
}

export function getProgramVersionForDate(date: Date | string): WorkoutProgramVersion {
  const dateKey = typeof date === "string" ? date.slice(0, 10) : [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => index === 0 ? String(part) : String(part).padStart(2, "0"))
    .join("-");
  return dateKey >= VERSION_2_START_DATE ? 2 : 1;
}

export function getWorkoutTemplateForDate(date: Date | string) {
  return getWorkoutTemplate(getProgramVersionForDate(date));
}

export function prescribedSetTotal(day: LegacyDayKey) {
  return WORKOUT_TEMPLATE[day].exercises.reduce((total, exercise) => total + exercise.sets, 0);
}

export const WORKOUT_BY_WEEKDAY = [null, "push-a", "pull-a", "legs-a", "push-b", "pull-b", "legs-b"] as const;

export const VERSION_2_WORKOUT_BY_WEEKDAY = [null, "push-a", "pull-a", "legs-a", null, "push-b", "pull-b"] as const;

export function workoutKeyForDate(date: Date) {
  const schedule = getProgramVersionForDate(date) === 2 ? VERSION_2_WORKOUT_BY_WEEKDAY : WORKOUT_BY_WEEKDAY;
  return schedule[date.getDay()];
}

export function upcomingScheduledWorkout(today: Date) {
  const candidate = new Date(today);
  for (let offset = 0; offset < 8; offset += 1) {
    const dayKey = workoutKeyForDate(candidate);
    if (dayKey) return { dayKey, date: new Date(candidate), isToday: offset === 0 };
    candidate.setDate(candidate.getDate() + 1);
  }
  return { dayKey: "push-a" as DayKey, date: candidate, isToday: false };
}

const ROTATION: DayKey[] = ["push-a", "pull-a", "legs-a", "legs-b"];

export function nextWorkoutKey(
  workouts: ReadonlyArray<{ dayKey: string; startedAt: string }>,
  today = new Date(),
): DayKey {
  const latest = [...workouts].sort(
    (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
  )[0];
  if (!latest) return ROTATION[0];
  if (getProgramVersionForDate(latest.startedAt) === 2) {
    for (let offset = 1; offset <= 8; offset += 1) {
      const candidate = new Date(latest.startedAt);
      candidate.setDate(candidate.getDate() + offset);
      const scheduled = workoutKeyForDate(candidate);
      if (scheduled) return scheduled;
    }
  }
  if (getProgramVersionForDate(today) === 2) {
    return upcomingScheduledWorkout(today).dayKey;
  }
  const latestIndex = ROTATION.indexOf(latest.dayKey as DayKey);
  return latestIndex === -1 ? ROTATION[0] : ROTATION[(latestIndex + 1) % ROTATION.length];
}

import type { DayKey } from "@/types";

export type ExerciseTemplate = {
  id: string;
  name: string;
  sets: number;
  notes?: string;
  finisher?: string;
};

export const KELSO_SHRUGS_FINISHER =
  "Kelso Shrugs: Immediately after technical failure on the final chest-supported row set of both Pull days.";

export const WORKOUT_TEMPLATE: Record<DayKey, { label: string; exercises: ExerciseTemplate[] }> = {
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

WORKOUT_TEMPLATE["push-b"].exercises = WORKOUT_TEMPLATE["push-a"].exercises.map((exercise) => ({
  ...exercise,
}));
WORKOUT_TEMPLATE["pull-b"].exercises = WORKOUT_TEMPLATE["pull-a"].exercises.map((exercise) => ({
  ...exercise,
}));

export function prescribedSetTotal(day: DayKey) {
  return WORKOUT_TEMPLATE[day].exercises.reduce((total, exercise) => total + exercise.sets, 0);
}

export const WORKOUT_BY_WEEKDAY = [null, "push-a", "pull-a", "legs-a", "push-b", "pull-b", "legs-b"] as const;

export function upcomingScheduledWorkout(today: Date) {
  const scheduledToday = WORKOUT_BY_WEEKDAY[today.getDay()];
  if (scheduledToday) return { dayKey: scheduledToday, date: today, isToday: true };

  const monday = new Date(today);
  monday.setDate(monday.getDate() + 1);
  return { dayKey: WORKOUT_BY_WEEKDAY[1], date: monday, isToday: false };
}

const ROTATION: DayKey[] = ["push-a", "pull-a", "legs-a", "legs-b"];

export function nextWorkoutKey(
  workouts: ReadonlyArray<{ dayKey: string; startedAt: string }>
): DayKey {
  const latest = [...workouts].sort(
    (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
  )[0];
  if (!latest) return ROTATION[0];
  const latestIndex = ROTATION.indexOf(latest.dayKey as DayKey);
  return latestIndex === -1 ? ROTATION[0] : ROTATION[(latestIndex + 1) % ROTATION.length];
}

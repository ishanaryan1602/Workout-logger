import type { ProgramExercise as ExerciseTemplate } from "./program-repository";

export type MuscleGroup =
  | "chest"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "forearms"
  | "abs"
  | "upper_back"
  | "lats"
  | "lower_back"
  | "glutes"
  | "quads"
  | "hamstrings"
  | "calves"
  | "obliques";

export type MuscleTarget = { id?: string; group?: MuscleGroup };

const exerciseMuscles: Record<string, MuscleGroup[]> = {
  "incline-db-press": ["chest", "shoulders", "triceps"],
  "smith-incline-press": ["chest", "shoulders", "triceps"],
  "machine-flat-press": ["chest", "shoulders", "triceps"],
  "recline-biceps-curl": ["biceps"],
  "pec-deck-fly": ["chest"],
  "lateral-raise": ["shoulders"],
  "single-arm-triceps-pushdown": ["triceps"],
  "lying-triceps-pushdown": ["triceps"],
  "cable-crunch": ["abs"],
  "lat-pulldown": ["lats", "biceps"],
  "wide-grip-lat-pulldown": ["lats", "upper_back", "biceps"],
  "chest-supported-row": ["upper_back", "lats", "shoulders"],
  "single-arm-cable-row": ["lats", "upper_back", "biceps"],
  "single-arm-lat-pulldown": ["lats", "biceps"],
  "reverse-pec-deck": ["shoulders", "upper_back"],
  "barbell-curl": ["biceps"],
  "reverse-curl": ["biceps", "forearms"],
  "db-shoulder-press": ["shoulders", "triceps"],
  "leg-press": ["quads", "glutes"],
  "leg-curl": ["hamstrings"],
  "leg-extension": ["quads"],
  "single-leg-extension": ["quads"],
  "db-shrugs": ["upper_back", "shoulders"],
  "cable-wrist-curl": ["forearms"],
  "romanian-deadlift": ["hamstrings", "glutes", "lower_back"],
  "stiff-leg-deadlift": ["hamstrings", "glutes", "lower_back"],
  "cuffed-cable-lateral-raise": ["shoulders"],
  "overhead-cable-triceps-extension": ["triceps"],
  "machine-seated-crunch": ["abs"],
  "hip-thrust": ["glutes", "hamstrings"],
};

const exerciseTargets: Record<string, MuscleTarget[]> = {
  "incline-db-press": [{ group: "chest" }, { id: "deltoids" }, { group: "triceps" }],
  "smith-incline-press": [{ group: "chest" }, { id: "deltoids" }, { group: "triceps" }],
  "machine-flat-press": [{ group: "chest" }, { id: "deltoids" }, { group: "triceps" }],
  "recline-biceps-curl": [{ group: "biceps" }],
  "pec-deck-fly": [{ group: "chest" }],
  "lateral-raise": [{ id: "deltoids" }],
  "single-arm-triceps-pushdown": [{ group: "triceps" }],
  "lying-triceps-pushdown": [{ group: "triceps" }],
  "cable-crunch": [{ group: "abs" }],
  "lat-pulldown": [{ group: "lats" }, { group: "biceps" }],
  "wide-grip-lat-pulldown": [{ group: "lats" }, { group: "upper_back" }, { group: "biceps" }],
  "chest-supported-row": [
    { group: "upper_back" },
    { group: "lats" },
    { id: "deltoids_back" },
    { group: "biceps" },
  ],
  "single-arm-cable-row": [{ group: "lats" }, { group: "upper_back" }, { group: "biceps" }],
  "single-arm-lat-pulldown": [{ group: "lats" }, { group: "biceps" }],
  "reverse-pec-deck": [{ id: "deltoids_back" }, { group: "upper_back" }],
  "barbell-curl": [{ group: "biceps" }],
  "reverse-curl": [{ group: "biceps" }, { group: "forearms" }],
  "db-shoulder-press": [{ id: "deltoids" }, { group: "triceps" }],
  "leg-press": [{ group: "quads" }, { group: "glutes" }],
  "leg-curl": [{ group: "hamstrings" }],
  "leg-extension": [{ group: "quads" }],
  "single-leg-extension": [{ group: "quads" }],
  "db-shrugs": [{ group: "upper_back" }],
  "cable-wrist-curl": [{ group: "forearms" }],
  "romanian-deadlift": [{ group: "hamstrings" }, { group: "glutes" }, { group: "lower_back" }],
  "stiff-leg-deadlift": [{ group: "hamstrings" }, { group: "glutes" }, { group: "lower_back" }],
  "cuffed-cable-lateral-raise": [{ id: "deltoids" }],
  "overhead-cable-triceps-extension": [{ group: "triceps" }],
  "machine-seated-crunch": [{ group: "abs" }],
  "hip-thrust": [{ group: "glutes" }, { group: "hamstrings" }],
};

export function muscleGroupsForExercises(exercises: Pick<ExerciseTemplate, "id">[]) {
  return Array.from(new Set(exercises.flatMap((exercise) => exerciseMuscles[exercise.id] ?? [])));
}

export function muscleHighlightsForExercises(exercises: Pick<ExerciseTemplate, "id">[]) {
  const targets = exercises.flatMap((exercise) => {
    return (
      exerciseTargets[exercise.id] ??
      (exerciseMuscles[exercise.id] ?? []).map((group) => ({ group }))
    );
  });

  return Array.from(
    new Map(targets.map((target) => [`${target.id ?? "group"}:${target.group ?? ""}`, target])).values()
  );
}

export type MuscleSetBreakdownItem = {
  key: string;
  label: string;
  targetSets: number;
  completedSets: number;
};

const BREAKDOWN_GROUP_MAP: Partial<Record<MuscleGroup, { key: string; label: string }>> = {
  chest: { key: "chest", label: "Chest" },
  triceps: { key: "triceps", label: "Triceps" },
  shoulders: { key: "shoulders", label: "Shoulders" },
  abs: { key: "abs", label: "Abs" },
  obliques: { key: "abs", label: "Abs" },
  upper_back: { key: "back", label: "Back" },
  lats: { key: "back", label: "Back" },
  lower_back: { key: "back", label: "Back" },
  biceps: { key: "biceps", label: "Biceps" },
  forearms: { key: "forearms", label: "Forearms" },
  quads: { key: "quads", label: "Quads" },
  hamstrings: { key: "hamstrings", label: "Hamstrings" },
  glutes: { key: "glutes", label: "Glutes" },
  calves: { key: "calves", label: "Calves" },
};

/** Groups prescribed and completed sets by each exercise's primary muscle target. */
export function muscleSetBreakdown(
  exercises: ReadonlyArray<{ id: string; sets: number; completedSets?: number }>
): MuscleSetBreakdownItem[] {
  const byGroup = new Map<string, MuscleSetBreakdownItem>();

  for (const exercise of exercises) {
    const primary = exerciseMuscles[exercise.id]?.[0];
    if (!primary) continue;
    const mapped = BREAKDOWN_GROUP_MAP[primary] ?? { key: primary, label: primary };
    const current = byGroup.get(mapped.key) ?? {
      key: mapped.key,
      label: mapped.label,
      targetSets: 0,
      completedSets: 0,
    };
    current.targetSets += exercise.sets;
    current.completedSets += exercise.completedSets ?? 0;
    byGroup.set(mapped.key, current);
  }

  return Array.from(byGroup.values()).sort((a, b) => b.targetSets - a.targetSets);
}

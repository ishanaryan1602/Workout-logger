import type { ExerciseCatalogRow } from "@/features/exercises/schemas";

export type MuscleSetBreakdownItem = {
  key: string;
  label: string;
  targetSets: number;
  completedSets: number;
};

/** "upper_arms" → "Upper arms": display form of a database value. */
export function formatCatalogLabel(value: string): string {
  const text = value.trim().replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Groups prescribed and completed sets by each exercise's body part from the exercises table. */
export function muscleSetBreakdown(
  exercises: ReadonlyArray<{ sets: number; completedSets?: number; catalog?: Pick<ExerciseCatalogRow, "body_part"> }>
): MuscleSetBreakdownItem[] {
  const byGroup = new Map<string, MuscleSetBreakdownItem>();

  for (const exercise of exercises) {
    const bodyPart = exercise.catalog?.body_part?.trim();
    if (!bodyPart) continue;
    const key = bodyPart.toLowerCase().replace(/[_\s]+/g, "_");
    const current = byGroup.get(key) ?? { key, label: formatCatalogLabel(bodyPart), targetSets: 0, completedSets: 0 };
    current.targetSets += exercise.sets;
    current.completedSets += exercise.completedSets ?? 0;
    byGroup.set(key, current);
  }

  return Array.from(byGroup.values()).sort((a, b) => b.targetSets - a.targetSets);
}

import { z } from "zod";

const stringListSchema = z
  .union([z.string(), z.array(z.string())])
  .nullable()
  .optional()
  .transform((value): string[] => {
    if (!value) return [];
    if (Array.isArray(value)) {
      return value.map((item) => item.trim()).filter(Boolean);
    }
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  });

const nullableTextSchema = z
  .string()
  .nullable()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  });

export const repdbExerciseSchema = z.object({
  id: z.string().trim().min(1),
  name_en: z.string().trim().min(1),
  description_en: nullableTextSchema,
  body_part: nullableTextSchema,
  force: nullableTextSchema,
  force_type: nullableTextSchema,
  primary_muscles: stringListSchema,
  secondary_muscles: stringListSchema,
});

export const repdbDatasetSchema = z.object({
  exercises: z.array(repdbExerciseSchema),
});

export type RepdbExerciseInput = z.input<typeof repdbExerciseSchema>;

export type ExerciseCatalogRow = {
  id: string;
  name: string;
  description: string | null;
  body_part: string | null;
  force: string | null;
  primary_muscles: string[];
  secondary_muscles: string[];
};

/**
 * Normalizes a validated RepDB exercise entry into the `public.exercises` row shape,
 * excluding images, tips, instructions, category, difficulty, mechanic, equipment and MET.
 */
export function normalizeRepdbExercise(raw: RepdbExerciseInput): ExerciseCatalogRow {
  const parsed = repdbExerciseSchema.parse(raw);
  return {
    id: parsed.id,
    name: parsed.name_en,
    description: parsed.description_en,
    body_part: parsed.body_part,
    force: parsed.force ?? parsed.force_type,
    primary_muscles: parsed.primary_muscles,
    secondary_muscles: parsed.secondary_muscles,
  };
}

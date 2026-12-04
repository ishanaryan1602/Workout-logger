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
  category: nullableTextSchema,
  difficulty: nullableTextSchema,
  mechanic: nullableTextSchema,
  force: nullableTextSchema,
  force_type: nullableTextSchema,
  equipment: stringListSchema,
  met: z.coerce.number().finite().nullable().optional().transform((v) => v ?? null),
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
  category: string | null;
  difficulty: string | null;
  mechanic: string | null;
  force: string | null;
  equipment: string[];
  met: number | null;
  primary_muscles: string[];
  secondary_muscles: string[];
};

/**
 * Normalizes a validated RepDB exercise entry into the `public.exercises` row shape,
 * excluding images, tips, and instructions.
 */
export function normalizeRepdbExercise(raw: RepdbExerciseInput): ExerciseCatalogRow {
  const parsed = repdbExerciseSchema.parse(raw);
  return {
    id: parsed.id,
    name: parsed.name_en,
    description: parsed.description_en,
    body_part: parsed.body_part,
    category: parsed.category,
    difficulty: parsed.difficulty,
    mechanic: parsed.mechanic,
    force: parsed.force ?? parsed.force_type,
    equipment: parsed.equipment,
    met: parsed.met,
    primary_muscles: parsed.primary_muscles,
    secondary_muscles: parsed.secondary_muscles,
  };
}

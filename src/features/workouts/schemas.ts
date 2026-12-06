import { z } from "zod";

export function isCompletedSetEntry(entry: { weight: string; reps: string } | undefined) {
  if (!entry || entry.weight.trim() === "") return false;
  const weight = Number(entry.weight);
  const reps = Number(entry.reps);
  return Number.isFinite(weight) && weight >= 0 && Number.isInteger(reps) && reps > 0;
}

export const loggedSetSchema = z.object({
  setNumber: z.number().int().positive(),
  weight: z.number().min(0),
  repetitions: z.number().int().min(0),
  actualRIR: z.number().min(0).max(10).optional(),
  completed: z.boolean(),
});

export const workoutSessionSchema = z.object({
  dayKey: z.enum(["push-a", "pull-a", "legs-a", "push-b", "pull-b", "legs-b", "upper-a", "lower-a", "upper-b", "lower-b", "accessory"]),
  templateVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  startedAt: z.coerce.date(),
  completedAt: z.coerce.date().optional(),
  notes: z.string().max(500).optional(),
  exercises: z.array(
    z.object({
      exerciseId: z.string().min(1),
      sets: z.array(loggedSetSchema),
    })
  ),
});

export const measurementSchema = z
  .object({
    measuredAt: z.coerce.date(),
    bodyWeightKg: z.number().positive().optional(),
    leftArmCm: z.number().positive().optional(),
    rightArmCm: z.number().positive().optional(),
    chestCm: z.number().positive().optional(),
    waistCm: z.number().positive().optional(),
    shouldersCm: z.number().positive().optional(),
    leftThighCm: z.number().positive().optional(),
    rightThighCm: z.number().positive().optional(),
    notes: z.string().max(500).optional(),
  })
  .refine(
    (value) => Object.keys(value).some((key) => key.endsWith("Kg") || key.endsWith("Cm")),
    "Enter at least one measurement"
  );

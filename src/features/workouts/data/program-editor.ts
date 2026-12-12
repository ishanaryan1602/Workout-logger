import { z } from "zod";
import { getSupabaseClient } from "@/lib/supabase/client";

export type EditorExercise = { id: string; catalogId?: string; name: string; sets: number; repRange: string; unit: "kg" | "plates"; notes?: string; finisher?: string; rowKey?: string /* editor only: keeps a replaced row mounted in place */ };
export type EditorDay = { dayKey: string; label: string; weekdays: number[]; exercises: EditorExercise[] };
export type EditorProgram = { name: string; durationWeeks: number; days: EditorDay[] };
export type CatalogExercise = { id: string; name: string; body_part: string | null };

const programSchema = z.object({
  name: z.string().trim().min(1, "Give the program a name"),
  durationWeeks: z.number().int().min(1, "Duration must be at least 1 week").max(104),
  days: z.array(z.object({
    label: z.string().trim().min(1, "Every day needs a name"),
    weekdays: z.array(z.number().int().min(0).max(6)).min(1, "Pick a weekday for every day"),
    exercises: z.array(z.object({ sets: z.number().int().min(1, "Sets must be at least 1") })),
  })).min(1, "Add at least one day"),
});

/** Day keys must stay stable for existing days (history points at them); new days get a unique slug. */
export function newDayKey(label: string, taken: Set<string>): string {
  const base = label.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "day";
  let key = base;
  for (let n = 2; taken.has(key); n += 1) key = `${base}-${n}`;
  return key;
}

export async function loadCatalog(): Promise<CatalogExercise[]> {
  const { data, error } = await getSupabaseClient().from("exercises").select("id, name, body_part").order("name");
  if (error) throw error;
  return data ?? [];
}

export async function saveProgram(program: EditorProgram): Promise<void> {
  // Empty days are not saved, so they need no name or weekday either.
  const days = program.days.filter((day) => day.exercises.length);
  if (!days.length) throw new Error("Add at least one exercise");
  const parsed = programSchema.safeParse({ ...program, days });
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const today = new Date();
  const effectiveFrom = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const { error } = await getSupabaseClient().rpc("save_program", { p: { ...program, days, effectiveFrom } });
  if (error) throw new Error(error.message);
}

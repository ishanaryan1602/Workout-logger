import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  normalizeRepdbExercise,
  repdbDatasetSchema,
  type ExerciseCatalogRow,
} from "../src/features/exercises/schemas";

const REPDB_URL = "https://exercise-dataset.com/exercises.json";
const BATCH_SIZE = 100;

const PROGRAM_EXERCISE_LINKS: Record<string, string> = {
  "incline-db-press": "incline-db-press",
  "recline-biceps-curl": "incline-db-curl",
  "wide-grip-lat-pulldown": "lat-pulldown",
  "lying-triceps-pushdown": "tricep-pushdown",
  "smith-incline-press": "smith-machine-incline-bench-press",
  "lateral-raise": "lateral-raise",
  "single-arm-lat-pulldown": "one-arm-lat-pulldown",
  "barbell-curl": "barbell-curl",
  "reverse-curl": "reverse-curl",
  "db-shoulder-press": "dumbbell-shoulder-press",
  "db-shrugs": "db-shrug",
  "cable-wrist-curl": "cable-wrist-curl",
  "incline-smith-press": "smith-machine-incline-bench-press",
  "machine-flat-press": "chest-press-machine",
  "pec-deck-fly": "pec-deck",
  "single-arm-triceps-pushdown": "single-arm-tricep-pushdown",
  "cable-crunch": "cable-crunch",
  "wrist-curl": "wrist-curl",
  "lat-pulldown": "lat-pulldown",
  "chest-supported-row": "chest-supported-machine-row",
  "single-arm-cable-row": "one-arm-seated-cable-row",
  "alternating-db-curl": "bicep-curl",
  "hammer-curl": "hammer-curl",
  "wrist-extension": "db-reverse-wrist-curl",
  "leg-press": "leg-press",
  "leg-extension": "leg-extension",
  "leg-curl": "leg-curl",
  "cuffed-cable-lateral-raise": "cable-lateral-raise",
  "reverse-pec-deck": "machine-reverse-fly",
  "romanian-deadlift": "romanian-deadlift",
  "close-grip-supinated-lat-pulldown": "reverse-grip-lat-pulldown",
  "stiff-leg-deadlift": "stiff-leg-deadlift",
  "single-leg-extension": "single-leg-extension",
  "hip-adduction-machine": "hip-adduction",
};

// RepDB body parts like "Upper Arms" / "Upper Legs" are too vague for the sets-by-body-part card,
// so program exercises get a specific muscle. Keys are catalog ids (or lower-cased names).
const BODY_PART_OVERRIDES: Record<string, string> = {
  "incline-db-press": "Chest",
  "chest-press-machine": "Chest",
  "pec-deck": "Chest",
  "incline-db-curl": "Biceps",
  "tricep-pushdown": "Triceps",
  "cable overhead tricep extension": "Triceps",
  "cable overhead triceps extension": "Triceps",
  "reverse-curl": "Forearms",
  "cable-wrist-curl": "Forearms",
  "lat-pulldown": "Lats",
  "reverse-grip-lat-pulldown": "Lats",
  "one-arm-seated-cable-row": "Lats",
  "chest-supported-machine-row": "Upper Back",
  "db-shrug": "Traps",
  "cable-lateral-raise": "Shoulders",
  "lateral-raise": "Shoulders",
  "dumbbell-shoulder-press": "Shoulders",
  "machine-reverse-fly": "Shoulders",
  "cable-crunch": "Abs",
  "machine seated crunch": "Abs",
  "leg-extension": "Quads",
  "single-leg-extension": "Quads",
  "leg-press": "Quads",
  "leg-curl": "Hamstrings",
  "romanian-deadlift": "Hamstrings",
  "stiff-leg-deadlift": "Hamstrings",
  "hip-adduction": "Adductors",
};

function loadLocalEnv() {
  const loadEnvFile = (process as NodeJS.Process & { loadEnvFile?: (path?: string) => void }).loadEnvFile;
  if (typeof loadEnvFile !== "function") return;

  for (const filename of [".env.local", ".env"]) {
    const fullPath = resolve(process.cwd(), filename);
    if (existsSync(fullPath)) {
      loadEnvFile(fullPath);
    }
  }
}

async function fetchExercises(): Promise<ExerciseCatalogRow[]> {
  const response = await fetch(REPDB_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${REPDB_URL}: ${response.status} ${response.statusText}`);
  }

  const rawJson: unknown = await response.json();
  const parsed = repdbDatasetSchema.parse(rawJson);
  return parsed.exercises.map((item) => {
    const row = normalizeRepdbExercise(item);
    const bodyPart = BODY_PART_OVERRIDES[row.id] ?? BODY_PART_OVERRIDES[row.name.toLowerCase()];
    return bodyPart ? { ...row, body_part: bodyPart } : row;
  });
}

async function seedExercises() {
  loadLocalEnv();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.",
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log(`Fetching exercise dataset from ${REPDB_URL}...`);
  const rows = await fetchExercises();
  console.log(`Validated ${rows.length} exercises. Upserting into public.exercises...`);

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase
      .from("exercises")
      .upsert(batch, { onConflict: "id" });

    if (error) {
      throw new Error(`Upsert failed at batch ${i / BATCH_SIZE + 1}: ${error.message}`);
    }
  }

  console.log(`Successfully seeded ${rows.length} exercises into public.exercises.`);

  const nameById = new Map(rows.map((row) => [row.id, row.name]));
  for (const [exerciseId, repdbId] of Object.entries(PROGRAM_EXERCISE_LINKS)) {
    const dbName = nameById.get(repdbId);
    const query = supabase
      .from("workout_program_exercises")
      .update(
        dbName
          ? { repdb_exercise_id: repdbId, exercise_name: dbName }
          : { repdb_exercise_id: repdbId },
      )
      .eq("exercise_id", exerciseId);
    // v3 links recline-biceps-curl to its own "recline-curl" catalog row.
    const { error } = await (exerciseId === "recline-biceps-curl" ? query.lt("version", 3) : query);
    if (error) {
      throw new Error(`Failed to link ${exerciseId} -> ${repdbId}: ${error.message}`);
    }
  }

  console.log("Linked workout_program_exercises.repdb_exercise_id in Supabase.");
}

seedExercises().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

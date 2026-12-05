import { measurementSchema, workoutSessionSchema } from "@/features/workouts/schemas";
import { loadWorkoutPrograms, programDay, programForDate } from "@/features/workouts/data/program-repository";
import { getSupabaseClient } from "@/lib/supabase/client";
import { getLocalDatabase, type PendingMutation } from "@/lib/local-db";
import { getSyncState, setSyncState } from "@/lib/sync-state";

const workers = new Map<string, Promise<void>>();

export function retryDelay(attempts: number): number {
  return Math.min(60 * 60_000, 2 ** Math.min(attempts, 12) * 1_000);
}

// An edit can move the date, so it must match its row by id; a new entry replaces whatever is on that date.
export function measurementConflictTarget(kind: PendingMutation["kind"]): string {
  return kind === "measurement.update" ? "id" : "user_id,measured_date";
}

async function dbWorkoutRows(userId: string, id: string, input: ReturnType<typeof workoutSessionSchema.parse>) {
  const programs = await loadWorkoutPrograms();
  const version = input.templateVersion ?? programForDate(programs, input.startedAt)?.version;
  const template = version == null ? undefined : programDay(programs, version, input.dayKey);
  if (!template || version == null) throw new Error("Workout program is unavailable");
  return {
    version,
    rows: input.exercises.flatMap((exercise) => exercise.sets.map((set) => {
    const metadata = template.exercises.find((item) => item.id === exercise.exerciseId);
    return {
    session_id: id,
    user_id: userId,
    exercise_id: exercise.exerciseId,
    exercise_name: metadata?.name ?? exercise.exerciseId,
    prescribed_sets: metadata?.sets ?? exercise.sets.length,
    exercise_order: template.exercises.findIndex((item) => item.id === exercise.exerciseId) + 1,
    set_number: set.setNumber,
    weight: set.weight,
    repetitions: set.repetitions,
    actual_rir: set.actualRIR ?? null,
    completed: set.completed,
    };
    })),
  };
}

async function processMutation(mutation: PendingMutation): Promise<void> {
  const supabase = getSupabaseClient();
  const payload = mutation.payload as { input?: unknown; id?: string };
  if (mutation.kind.startsWith("workout.")) {
    if (mutation.kind === "workout.delete") {
      const { error } = await supabase.from("workout_sessions").delete().eq("id", mutation.entityId);
      if (error) throw error;
      return;
    }
    const input = workoutSessionSchema.parse(payload.input);
    const { rows, version } = await dbWorkoutRows(mutation.userId, mutation.entityId, input);
    const { error } = await supabase.rpc("save_workout", {
      p_session_id: mutation.entityId,
      p_day_key: input.dayKey,
      p_template_version: version,
      p_started_at: input.startedAt.toISOString(),
      p_completed_at: (input.completedAt ?? new Date()).toISOString(),
      p_notes: input.notes ?? null,
      p_sets: rows.map(({ session_id: _sessionId, user_id: _userId, ...row }) => row),
    });
    if (error) throw error;
    return;
  }

  if (mutation.kind === "measurement.delete") {
    const { error } = await supabase.from("measurements").delete().eq("id", mutation.entityId);
    if (error) throw error;
    return;
  }
  const input = measurementSchema.parse(payload.input);
  const row = {
    id: mutation.entityId,
    user_id: mutation.userId,
    measured_at: input.measuredAt.toISOString(),
    body_weight_kg: input.bodyWeightKg ?? null,
    left_arm_cm: input.leftArmCm ?? null,
    right_arm_cm: input.rightArmCm ?? null,
    chest_cm: input.chestCm ?? null,
    waist_cm: input.waistCm ?? null,
    shoulders_cm: input.shouldersCm ?? null,
    left_thigh_cm: input.leftThighCm ?? null,
    right_thigh_cm: input.rightThighCm ?? null,
    notes: input.notes ?? null,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("measurements").upsert(row, { onConflict: measurementConflictTarget(mutation.kind) });
  if (error) throw error;
}

export function syncPendingMutations(userId: string): Promise<void> {
  const existing = workers.get(userId);
  if (existing) return existing;
  const worker = (async () => {
    const db = getLocalDatabase();
    if (!db || !navigator.onLine) return;
    setSyncState(userId, "syncing");
    while (true) {
      const next = await db.pendingMutations.where("userId").equals(userId).sortBy("createdAt").then((rows) =>
        rows.find((row) => row.nextAttemptAt <= Date.now()),
      );
      if (!next) return;
      try {
        await processMutation(next);
        await db.pendingMutations.delete(next.id);
      } catch (error) {
        const attempts = next.attempts + 1;
        await db.pendingMutations.update(next.id, {
          attempts,
          status: "failed",
          nextAttemptAt: Date.now() + retryDelay(attempts),
          lastError: error instanceof Error ? error.message : "Synchronization failed",
        });
        setSyncState(userId, "failed");
        return;
      }
    }
  })().finally(() => {
    if (getSyncState(userId) !== "failed") setSyncState(userId, "idle");
    workers.delete(userId);
  });
  workers.set(userId, worker);
  return worker;
}

export function installSyncListeners(userId: string): () => void {
  const sync = () => void syncPendingMutations(userId);
  window.addEventListener("online", sync);
  window.addEventListener("visibilitychange", sync);
  sync();
  return () => {
    window.removeEventListener("online", sync);
    window.removeEventListener("visibilitychange", sync);
  };
}

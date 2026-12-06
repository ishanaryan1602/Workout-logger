import {
  getLocalDatabase,
  isQuotaError,
  markLocalStorageUnavailable,
  newMutationId,
  type MutationKind,
  type PendingMutation,
  type WorkoutDraft,
} from "@/lib/local-db";
import type { MeasurementRecord, WorkoutSessionRecord } from "@/types";

async function transaction<T>(operation: () => Promise<T>): Promise<T | null> {
  try {
    return await operation();
  } catch (error) {
    if (isQuotaError(error)) markLocalStorageUnavailable();
    else console.error("[FORM] local mutation failed; falling back to a direct save", error);
    return null;
  }
}

function mutation(userId: string, kind: MutationKind, entityId: string, payload: unknown): PendingMutation {
  const now = Date.now();
  return { id: newMutationId(), userId, kind, entityId, payload, createdAt: now, attempts: 0, nextAttemptAt: now, status: "pending" };
}

export async function saveLocalWorkout(userId: string, workout: WorkoutSessionRecord, kind: "workout.create" | "workout.update", payload: unknown, draft?: WorkoutDraft): Promise<boolean> {
  const db = getLocalDatabase();
  if (!db) return false;
  return (await transaction(async () => {
    await db.transaction("rw", [db.workouts, db.pendingMutations, db.workoutDrafts], async () => {
      if (draft) {
        const current = await db.workoutDrafts.get(userId);
        if (current?.id !== draft.id || current.revision !== draft.revision) {
          throw new Error("Workout draft changed");
        }
        await db.workoutDrafts.delete(userId);
      }
      await db.workouts.put({ ...workout, userId, updatedAt: Date.now() });
      await db.pendingMutations.add(mutation(userId, kind, workout.id, payload));
    });
    return true;
  })) ?? false;
}

export async function deleteLocalWorkout(userId: string, id: string): Promise<boolean> {
  const db = getLocalDatabase();
  if (!db) return false;
  return (await transaction(async () => {
    await db.transaction("rw", db.workouts, db.pendingMutations, async () => {
      await db.workouts.delete(id);
      await db.pendingMutations.add(mutation(userId, "workout.delete", id, null));
    });
    return true;
  })) ?? false;
}

export async function saveLocalMeasurement(userId: string, measurement: MeasurementRecord, kind: "measurement.upsert" | "measurement.update", payload: unknown): Promise<boolean> {
  const db = getLocalDatabase();
  if (!db) return false;
  return (await transaction(async () => {
    await db.transaction("rw", db.measurements, db.pendingMutations, async () => {
      await db.measurements.put({ ...measurement, userId, updatedAt: Date.now() });
      await db.pendingMutations.add(mutation(userId, kind, measurement.id, payload));
    });
    return true;
  })) ?? false;
}

export async function deleteLocalMeasurement(userId: string, id: string): Promise<boolean> {
  const db = getLocalDatabase();
  if (!db) return false;
  return (await transaction(async () => {
    await db.transaction("rw", db.measurements, db.pendingMutations, async () => {
      await db.measurements.delete(id);
      await db.pendingMutations.add(mutation(userId, "measurement.delete", id, null));
    });
    return true;
  })) ?? false;
}

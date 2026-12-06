import {
  getLocalDatabase,
  isQuotaError,
  markLocalStorageUnavailable,
  type LocalMeasurement,
  type LocalWorkout,
} from "@/lib/local-db";
import type { MeasurementRecord, WorkoutSessionRecord } from "@/types";

async function safely<T>(operation: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isQuotaError(error)) markLocalStorageUnavailable();
    else console.error("[FORM] local cache operation failed", error); // was silent, which hid the measurements sync bug
    return fallback;
  }
}

export async function readLocalWorkouts(userId: string): Promise<WorkoutSessionRecord[]> {
  const db = getLocalDatabase();
  if (!db) return [];
  return safely(
    async () => (await db.workouts.where("userId").equals(userId).sortBy("startedAt"))
      .reverse()
      .map(({ userId: _userId, updatedAt: _updatedAt, ...workout }) => workout),
    [],
  );
}

export async function readLocalWorkout(userId: string, id: string): Promise<WorkoutSessionRecord | null> {
  const db = getLocalDatabase();
  if (!db) return null;
  return safely(async () => {
    const workout = await db.workouts.get(id);
    if (!workout || workout.userId !== userId) return null;
    const { userId: _userId, updatedAt: _updatedAt, ...record } = workout;
    return record;
  }, null);
}

export async function writeLocalWorkouts(userId: string, workouts: WorkoutSessionRecord[]): Promise<void> {
  const db = getLocalDatabase();
  if (!db) return;
  await safely(async () => {
    await db.transaction("rw", db.workouts, db.pendingMutations, async () => {
      const pending = new Set(
        (await db.pendingMutations.where("userId").equals(userId).toArray()).map((mutation) => mutation.entityId),
      );
      for (const workout of workouts) {
        if (!pending.has(workout.id)) {
          await db.workouts.put({ ...workout, userId, updatedAt: Date.now() });
        }
      }
    });
  }, undefined);
}

export async function readLocalMeasurements(userId: string): Promise<MeasurementRecord[]> {
  const db = getLocalDatabase();
  if (!db) return [];
  return safely(
    async () => (await db.measurements.where("userId").equals(userId).sortBy("measuredAt"))
      .reverse()
      .map(({ userId: _userId, updatedAt: _updatedAt, ...measurement }) => measurement),
    [],
  );
}

export async function writeLocalMeasurements(userId: string, measurements: MeasurementRecord[]): Promise<void> {
  const db = getLocalDatabase();
  if (!db) return;
  await safely(async () => {
    await db.transaction("rw", db.measurements, db.pendingMutations, async () => {
      const pending = new Set(
        (await db.pendingMutations.where("userId").equals(userId).toArray()).map((mutation) => mutation.entityId),
      );
      for (const measurement of measurements) {
        if (!pending.has(measurement.id)) {
          await db.measurements.put({ ...measurement, userId, updatedAt: Date.now() });
        }
      }
    });
  }, undefined);
}

export async function writeLocalWorkout(userId: string, workout: WorkoutSessionRecord): Promise<void> {
  const db = getLocalDatabase();
  if (!db) return;
  await safely(() => db.workouts.put({ ...workout, userId, updatedAt: Date.now() }).then(() => undefined), undefined);
}

export async function writeLocalMeasurement(userId: string, measurement: MeasurementRecord): Promise<void> {
  const db = getLocalDatabase();
  if (!db) return;
  await safely(() => db.measurements.put({ ...measurement, userId, updatedAt: Date.now() }).then(() => undefined), undefined);
}

export async function deleteLocalWorkout(userId: string, id: string): Promise<void> {
  const db = getLocalDatabase();
  if (!db) return;
  await safely(async () => {
    const row = await db.workouts.get(id);
    if (row?.userId === userId) await db.workouts.delete(id);
  }, undefined);
}

export async function deleteLocalMeasurement(userId: string, id: string): Promise<void> {
  const db = getLocalDatabase();
  if (!db) return;
  await safely(async () => {
    const row = await db.measurements.get(id);
    if (row?.userId === userId) await db.measurements.delete(id);
  }, undefined);
}

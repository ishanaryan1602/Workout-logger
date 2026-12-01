import Dexie, { type Table } from "dexie";
import type { DayKey, MeasurementRecord, WorkoutSessionRecord } from "@/types";

export type LocalWorkout = WorkoutSessionRecord & { userId: string; updatedAt: number };
export type LocalMeasurement = MeasurementRecord & { userId: string; updatedAt: number };

export type WorkoutDraft = {
  userId: string;
  id: string;
  dayKey: DayKey;
  startedAt: string;
  revision: number;
  exercises: WorkoutSessionRecord["exercises"];
};

export type MutationKind =
  | "workout.create"
  | "workout.update"
  | "workout.delete"
  | "measurement.upsert"
  | "measurement.update"
  | "measurement.delete";

export type PendingMutation = {
  id: string;
  userId: string;
  kind: MutationKind;
  entityId: string;
  payload: unknown;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  lastError?: string;
  status: "pending" | "failed";
};

export type SyncMetadata = {
  userId: string;
  lastWorkoutSyncAt?: number;
  lastMeasurementSyncAt?: number;
  lastError?: string;
};

class FormLocalDatabase extends Dexie {
  workoutDrafts!: Table<WorkoutDraft, string>;
  workouts!: Table<LocalWorkout, string>;
  measurements!: Table<LocalMeasurement, string>;
  pendingMutations!: Table<PendingMutation, string>;
  syncMetadata!: Table<SyncMetadata, string>;

  constructor() {
    super("form-local-first");
    this.version(1).stores({
      workouts: "id, userId, [userId+updatedAt], startedAt",
      measurements: "id, userId, [userId+updatedAt], measuredAt",
      pendingMutations: "id, userId, [userId+nextAttemptAt], entityId, status",
      syncMetadata: "userId",
    });
    this.version(2).stores({ workoutDrafts: "userId" });
  }
}

let database: FormLocalDatabase | null = null;
let unavailable = false;

export function getLocalDatabase(): FormLocalDatabase | null {
  if (typeof window === "undefined" || typeof indexedDB === "undefined" || unavailable) {
    return null;
  }
  if (!database) database = new FormLocalDatabase();
  return database;
}

export function markLocalStorageUnavailable(): void {
  unavailable = true;
}

export function isLocalStorageAvailable(): boolean {
  return getLocalDatabase() !== null;
}

export function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException &&
    (error.name === "QuotaExceededError" || error.name === "UnknownError");
}

export function newMutationId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

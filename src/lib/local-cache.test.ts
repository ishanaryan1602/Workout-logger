// @vitest-environment node
import "fake-indexeddb/auto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MeasurementRecord, WorkoutSessionRecord } from "@/types";

// getLocalDatabase() needs a window; the cache code only uses indexedDB.
(globalThis as { window?: unknown }).window = globalThis;
(globalThis as { dispatchEvent?: unknown }).dispatchEvent = () => true; // draft code announces changes to the page

// Programs come only from the database; give the draft code one in-memory program.
vi.mock("@/features/workouts/data/program-repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/workouts/data/program-repository")>()),
  loadWorkoutPrograms: async () => [{
    version: 1, name: "Test", effectiveFrom: "2020-01-01", durationWeeks: 16,
    days: { "push-a": { dayKey: "push-a", label: "Push", weekday: 1, weekdays: [1], isRestDay: false, sortOrder: 1, exercises: [{ id: "incline-db-press", name: "Incline Dumbbell Press", sets: 2 }] } },
  }],
}));

const user = "user-1";
const other = "user-2";

function measurement(id: string, measuredAt: string): MeasurementRecord {
  return { id, measuredAt, bodyWeightKg: 80 };
}
function workout(id: string, startedAt: string): WorkoutSessionRecord {
  return { id, dayKey: "upper-a", templateVersion: 3, startedAt, status: "completed", exercises: [] } as unknown as WorkoutSessionRecord;
}

let cache: typeof import("@/lib/local-cache");
let mutations: typeof import("@/lib/local-mutations");
let db: NonNullable<ReturnType<typeof import("@/lib/local-db").getLocalDatabase>>;

beforeAll(async () => {
  cache = await import("@/lib/local-cache");
  mutations = await import("@/lib/local-mutations");
  const local = await import("@/lib/local-db");
  const opened = local.getLocalDatabase();
  if (!opened) throw new Error("fake IndexedDB was not picked up");
  db = opened;
});

beforeEach(async () => {
  await Promise.all([db.workouts.clear(), db.measurements.clear(), db.pendingMutations.clear(), db.workoutDrafts.clear()]);
});

describe("local cache", () => {
  it("stores every server measurement on the device (regression: transaction missed pendingMutations and silently stored nothing)", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await cache.writeLocalMeasurements(user, [
      measurement("a", "2026-09-10T00:00:00.000Z"),
      measurement("b", "2026-12-01T00:00:00.000Z"),
      measurement("c", "2026-12-03T00:00:00.000Z"),
    ]);
    const stored = await cache.readLocalMeasurements(user);
    expect(stored.map((row) => row.id)).toEqual(["c", "b", "a"]);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("stores every server workout on the device", async () => {
    await cache.writeLocalWorkouts(user, [workout("w1", "2026-12-01T10:00:00.000Z"), workout("w2", "2026-12-03T10:00:00.000Z")]);
    expect((await cache.readLocalWorkouts(user)).map((row) => row.id)).toEqual(["w2", "w1"]);
  });

  it("does not overwrite a row that has an unsynced local change", async () => {
    await mutations.saveLocalMeasurement(user, { ...measurement("a", "2026-09-10T00:00:00.000Z"), bodyWeightKg: 99 }, "measurement.update", {});
    await cache.writeLocalMeasurements(user, [measurement("a", "2026-09-10T00:00:00.000Z"), measurement("b", "2026-12-01T00:00:00.000Z")]);
    const stored = await cache.readLocalMeasurements(user);
    expect(stored.find((row) => row.id === "a")?.bodyWeightKg).toBe(99);
    expect(stored.map((row) => row.id).sort()).toEqual(["a", "b"]);
  });

  it("keeps editing one entry from hiding the others", async () => {
    await cache.writeLocalMeasurements(user, [measurement("a", "2026-09-10T00:00:00.000Z"), measurement("b", "2026-12-01T00:00:00.000Z")]);
    await mutations.saveLocalMeasurement(user, { ...measurement("a", "2026-09-10T00:00:00.000Z"), bodyWeightKg: 81 }, "measurement.update", {});
    expect((await cache.readLocalMeasurements(user)).map((row) => row.id).sort()).toEqual(["a", "b"]);
  });

  it("keeps each user's rows separate", async () => {
    await cache.writeLocalMeasurements(user, [measurement("a", "2026-09-10T00:00:00.000Z")]);
    await cache.writeLocalMeasurements(other, [measurement("b", "2026-12-01T00:00:00.000Z")]);
    expect((await cache.readLocalMeasurements(user)).map((row) => row.id)).toEqual(["a"]);
  });
});

describe("local mutations", () => {
  it("queues a pending mutation with each local save and delete", async () => {
    expect(await mutations.saveLocalMeasurement(user, measurement("a", "2026-09-10T00:00:00.000Z"), "measurement.upsert", {})).toBe(true);
    expect(await mutations.saveLocalWorkout(user, workout("w1", "2026-12-01T10:00:00.000Z"), "workout.create", {})).toBe(true);
    expect(await mutations.deleteLocalMeasurement(user, "a")).toBe(true);
    expect(await mutations.deleteLocalWorkout(user, "w1")).toBe(true);
    expect((await db.pendingMutations.toArray()).map((row) => row.kind).sort()).toEqual([
      "measurement.delete", "measurement.upsert", "workout.create", "workout.delete",
    ]);
    expect(await db.measurements.count()).toBe(0);
    expect(await db.workouts.count()).toBe(0);
  });

  it("removes the draft when its workout is saved", async () => {
    const draft = { userId: user, id: "d1", dayKey: "upper-a" as const, startedAt: "2026-12-07T10:00:00.000Z", revision: 0, exercises: [] };
    await db.workoutDrafts.put(draft);
    expect(await mutations.saveLocalWorkout(user, workout("w1", "2026-12-07T10:00:00.000Z"), "workout.create", {}, draft)).toBe(true);
    expect(await db.workoutDrafts.count()).toBe(0);
  });

  it("refuses to save over a draft that changed in another tab", async () => {
    const draft = { userId: user, id: "d1", dayKey: "upper-a" as const, startedAt: "2026-12-07T10:00:00.000Z", revision: 0, exercises: [] };
    await db.workoutDrafts.put({ ...draft, revision: 1 });
    expect(await mutations.saveLocalWorkout(user, workout("w1", "2026-12-07T10:00:00.000Z"), "workout.create", {}, draft)).toBe(false);
    expect(await db.workoutDrafts.count()).toBe(1);
    expect(await db.workouts.count()).toBe(0);
  });
});

describe("workout drafts", () => {
  it("starts one draft per user from the active program and logs sets without losing them", async () => {
    const drafts = await import("@/features/workouts/draft-repository");
    const first = await drafts.startWorkoutDraft(user, "push-a");
    expect(first.exercises.length).toBeGreaterThan(0);
    const again = await drafts.startWorkoutDraft(user, "pull-a");
    expect(again.id).toBe(first.id);
    const logged = await drafts.logDraftSet(first, first.exercises[0].exerciseId, { setNumber: 1, weight: 100, repetitions: 8, completed: true });
    expect((await drafts.readWorkoutDraft(user))?.exercises[0].sets).toHaveLength(1);
    expect(logged.revision).toBe(1);
  });
});

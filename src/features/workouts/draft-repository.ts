import { loadWorkoutPrograms, programForDate } from "@/features/workouts/data/program-repository";
import { loggedSetSchema } from "@/features/workouts/schemas";
import { getLocalDatabase, newMutationId, type WorkoutDraft } from "@/lib/local-db";
import type { DayKey, LoggedSet, WorkoutSessionRecord } from "@/types";

function storage() {
  const db = getLocalDatabase();
  if (!db) throw new Error("Workout storage is unavailable on this device.");
  return db;
}

export function readWorkoutDraft(userId: string) {
  return storage().workoutDrafts.get(userId);
}

function notifyDraftChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("form:draft-change"));
  }
}

export async function startWorkoutDraft(userId: string, dayKey: DayKey): Promise<WorkoutDraft> {
  const db = storage();
  // Awaited before the transaction: a network fetch inside a Dexie transaction can let it auto-commit.
  const exercises = programForDate(await loadWorkoutPrograms(), new Date())?.days[dayKey]?.exercises ?? [];
  const created = await db.transaction("rw", db.workoutDrafts, async () => {
    const existing = await db.workoutDrafts.get(userId);
    if (existing) return existing;
    const draft: WorkoutDraft = {
      userId,
      id: newMutationId(),
      dayKey,
      startedAt: new Date().toISOString(),
      revision: 0,
      exercises: exercises.map((exercise) => ({
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        prescribedSets: exercise.sets,
        sets: [],
      })),
    };
    await db.workoutDrafts.add(draft);
    return draft;
  });
  notifyDraftChange();
  return created;
}

async function changeDraft(draft: WorkoutDraft, change: (current: WorkoutDraft) => Promise<unknown>) {
  const db = storage();
  await db.transaction("rw", db.workoutDrafts, async () => {
    const current = await db.workoutDrafts.get(draft.userId);
    if (current?.id !== draft.id || current.revision !== draft.revision) {
      throw new Error("This workout changed in another tab. Reopen it to see your saved sets.");
    }
    await change(current);
  });
  notifyDraftChange();
}

export async function logDraftSet(draft: WorkoutDraft, exerciseId: string, input: LoggedSet) {
  const set = loggedSetSchema.parse(input);
  const next: WorkoutDraft = {
    ...draft,
    revision: draft.revision + 1,
    exercises: draft.exercises.map((exercise) => exercise.exerciseId === exerciseId ? {
      ...exercise,
      sets: [...exercise.sets.filter((entry) => entry.setNumber !== set.setNumber), set]
        .sort((a, b) => a.setNumber - b.setNumber),
    } : exercise),
  };
  await changeDraft(draft, () => storage().workoutDrafts.put(next));
  return next;
}

export async function removeDraftSet(draft: WorkoutDraft, exerciseId: string, setNumber: number) {
  const next: WorkoutDraft = {
    ...draft,
    revision: draft.revision + 1,
    exercises: draft.exercises.map((exercise) => exercise.exerciseId === exerciseId
      ? { ...exercise, sets: exercise.sets.filter((entry) => entry.setNumber !== setNumber) }
      : exercise),
  };
  await changeDraft(draft, () => storage().workoutDrafts.put(next));
  return next;
}

export function discardWorkoutDraft(draft: WorkoutDraft) {
  return changeDraft(draft, () => storage().workoutDrafts.delete(draft.userId));
}

export function previousWorkoutSets(history: WorkoutSessionRecord[]) {
  const previous = new Map<string, Map<number, LoggedSet>>();
  const sessions = [...history].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  for (const session of sessions) {
    if (session.status !== "completed") continue;
    for (const exercise of session.exercises) {
      if (previous.has(exercise.exerciseId)) continue;
      const sets = exercise.sets.filter((set) => set.completed && set.repetitions > 0);
      if (sets.length) previous.set(exercise.exerciseId, new Map(sets.map((set) => [set.setNumber, set])));
    }
  }
  return previous;
}

export type SetHint = { weight: number; repetitions: number };

/** Hint for one set: the same set from the last completed workout, else the exercise's saved PR. */
export function setHint(
  previous: Map<string, Map<number, LoggedSet>>,
  records: ReadonlyMap<string, SetHint>,
  exerciseId: string,
  setNumber: number,
): SetHint | undefined {
  return previous.get(exerciseId)?.get(setNumber) ?? records.get(exerciseId);
}

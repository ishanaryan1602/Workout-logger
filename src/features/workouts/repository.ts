import {
  loadWorkoutPrograms,
  programDay,
  programForDate,
} from "@/features/workouts/data/program-repository";
import { workoutSessionSchema } from "@/features/workouts/schemas";
import { isSupabaseConfigured } from "@/lib/config";
import { AuthenticationRequiredError, getSupabaseClient, requireAuthenticatedUser } from "@/lib/supabase/client";
import { readLocalWorkout, readLocalWorkouts, writeLocalWorkouts } from "@/lib/local-cache";
import { deleteLocalWorkout, saveLocalWorkout } from "@/lib/local-mutations";
import { isLocalStorageAvailable, newMutationId, type WorkoutDraft } from "@/lib/local-db";
import { syncPendingMutations } from "@/lib/sync-engine";
import { queryClient, queryKeys } from "@/lib/query-client";
import type { DayKey, LoggedExercise, LoggedSet, WorkoutSessionRecord } from "@/types";

export type WorkoutSetRow = {
  exercise_id: string;
  exercise_name: string;
  prescribed_sets: number;
  exercise_order?: number | null;
  set_number: number;
  weight: number | string;
  repetitions: number;
  actual_rir: number | string | null;
  completed: boolean;
};

export type WorkoutSessionRow = {
  id: string;
  day_key: DayKey;
  template_version: number;
  started_at: string;
  completed_at: string | null;
  status: string;
  notes: string | null;
  workout_sets?: WorkoutSetRow[] | null;
};

export type SaveWorkoutInput = {
  dayKey: DayKey;
  templateVersion?: number;
  startedAt: string;
  completedAt?: string;
  notes?: string;
  exercises: Array<{
    exerciseId: string;
    sets: LoggedSet[];
  }>;
};

const SESSION_SELECT =
  "id, day_key, template_version, started_at, completed_at, status, notes, workout_sets(exercise_id, exercise_name, prescribed_sets, exercise_order, set_number, weight, repetitions, actual_rir, completed)";
const SESSION_META_SELECT = "id, day_key, template_version, started_at, completed_at, status, notes";
const SET_SELECT = "session_id, exercise_id, exercise_name, prescribed_sets, exercise_order, set_number, weight, repetitions, actual_rir, completed";

export function mapSessionRowToRecord(row: WorkoutSessionRow): WorkoutSessionRecord {
  const grouped = new Map<string, LoggedExercise>();
  const exerciseOrder = new Map<string, number>();
  const sortedSets = [...(row.workout_sets ?? [])].sort((a, b) => a.set_number - b.set_number);

  for (const setRow of sortedSets) {
    const existing = grouped.get(setRow.exercise_id) ?? {
      exerciseId: setRow.exercise_id,
      exerciseName: setRow.exercise_name,
      prescribedSets: setRow.prescribed_sets,
      sets: [],
    };
    existing.sets.push({
      setNumber: setRow.set_number,
      weight: Number(setRow.weight),
      repetitions: Number(setRow.repetitions),
      actualRIR: setRow.actual_rir != null ? Number(setRow.actual_rir) : undefined,
      // Older clients marked empty rows complete and stored zero repetitions.
      completed: setRow.completed && Number(setRow.repetitions) > 0,
    });
    grouped.set(setRow.exercise_id, existing);
    if (setRow.exercise_order != null) exerciseOrder.set(setRow.exercise_id, setRow.exercise_order);
  }

  const exercises = Array.from(grouped.values()).sort((a, b) => {
    const orderA = exerciseOrder.get(a.exerciseId);
    const orderB = exerciseOrder.get(b.exerciseId);
    if (orderA != null && orderB != null) return orderA - orderB;
    if (orderA != null) return -1;
    if (orderB != null) return 1;
    return a.exerciseId.localeCompare(b.exerciseId);
  });

  return {
    id: row.id,
    dayKey: row.day_key,
    templateVersion: row.template_version,
    startedAt: row.started_at,
    completedAt: row.completed_at ?? undefined,
    status: row.status,
    notes: row.notes ?? undefined,
    exercises,
  };
}

let listCache: { userId: string; expires: number; promise: Promise<WorkoutSessionRecord[]> } | undefined;
function invalidateList() { listCache = undefined; }

export async function listWorkouts(): Promise<WorkoutSessionRecord[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = getSupabaseClient();
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) {
    invalidateList();
    throw new AuthenticationRequiredError();
  }
  const userId = session.user.id;
  const cached = queryClient.getQueryData<WorkoutSessionRecord[]>(queryKeys.workouts(userId));
  const cacheAge = queryClient.getQueryState(queryKeys.workouts(userId))?.dataUpdatedAt ?? 0;
  if (!isLocalStorageAvailable() && cached && Date.now() - cacheAge < 30_000) return cached;
  if (!isLocalStorageAvailable() && cached) {
    void refreshWorkouts(userId).catch(() => undefined);
    return cached;
  }
  const local = await readLocalWorkouts(userId);
  if (local.length > 0) {
    queryClient.setQueryData(queryKeys.workouts(userId), local);
    void refreshWorkouts(userId).catch(() => undefined);
    return local;
  }
  return refreshWorkouts(userId);
}

async function refreshWorkouts(userId: string): Promise<WorkoutSessionRecord[]> {
  const supabase = getSupabaseClient();
  if (listCache?.userId === userId && listCache.expires > Date.now()) return listCache.promise;
  const promise = (async () => {
    const nested = await supabase.from("workout_sessions").select(SESSION_SELECT).eq("user_id", userId).order("started_at", { ascending: false });
    let rows: WorkoutSessionRow[];
    if (!nested.error) {
      rows = nested.data as WorkoutSessionRow[];
    } else {
      const sessions = await supabase.from("workout_sessions").select(SESSION_META_SELECT).eq("user_id", userId).order("started_at", { ascending: false });
      if (sessions.error) throw sessions.error;
      const sessionRows = sessions.data as Omit<WorkoutSessionRow, "workout_sets">[];
      const ids = sessionRows.map((session) => session.id);
      const sets = ids.length
        ? await supabase.from("workout_sets").select(SET_SELECT).eq("user_id", userId).in("session_id", ids)
        : { data: [], error: null };
      if (sets.error) throw nested.error;
      const grouped = new Map<string, WorkoutSetRow[]>();
      for (const set of (sets.data ?? []) as Array<WorkoutSetRow & { session_id: string }>) {
        const current = grouped.get(set.session_id) ?? [];
        current.push(set);
        grouped.set(set.session_id, current);
      }
      rows = sessionRows.map((session) => ({ ...session, workout_sets: grouped.get(session.id) ?? [] }));
    }
    const records = rows.map(mapSessionRowToRecord);
    await writeLocalWorkouts(userId, records);
    const current = await readLocalWorkouts(userId);
    // IndexedDB is a cache, not the source of truth. If persistence is
    // unavailable or fails, never turn a successful Supabase response into an
    // empty history screen.
    const visible = current.length > 0 || records.length === 0 ? current : records;
    queryClient.setQueryData(queryKeys.workouts(userId), visible);
    return visible;
  })();
  listCache = { userId, expires: Date.now() + 30000, promise };
  try { return await promise; } catch (error) { if (listCache?.promise === promise) invalidateList(); throw error; }
}

export async function getWorkoutById(id: string): Promise<WorkoutSessionRecord | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = getSupabaseClient();
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) throw new AuthenticationRequiredError();
  const local = await readLocalWorkout(session.user.id, id);
  try {
    // Detail and edit screens need the authoritative record immediately. A
    // background refresh is not enough because those pages do not subscribe
    // to the query cache after their initial load.
    const remote = await refreshWorkoutById(id, session.user.id);
    if (remote) return remote;
  } catch (error) {
    // Preserve offline/local-first behavior when the database cannot be read.
    if (!local) throw error;
  }
  if (local) {
    queryClient.setQueryData(queryKeys.workout(session.user.id, id), local);
  }
  return local;
}

async function refreshWorkoutById(id: string, userId: string): Promise<WorkoutSessionRecord | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("workout_sessions")
    .select(SESSION_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  const record = data ? mapSessionRowToRecord(data as WorkoutSessionRow) : null;
  if (record) {
    await writeLocalWorkouts(userId, [record]);
    const current = await readLocalWorkout(userId, id);
    queryClient.setQueryData(queryKeys.workout(userId, id), current);
    queryClient.setQueryData<WorkoutSessionRecord[] | undefined>(queryKeys.workouts(userId), (rows) =>
      rows && current ? [current, ...rows.filter((row) => row.id !== id)] : rows,
    );
  }
  return record;
}

export async function finishWorkoutDraft(draft: WorkoutDraft): Promise<WorkoutSessionRecord> {
  const completedAt = new Date().toISOString();
  const exercises = draft.exercises.filter((exercise) => exercise.sets.length > 0);
  const templateVersion = programForDate(await loadWorkoutPrograms(), draft.startedAt)?.version;
  if (templateVersion == null) throw new Error("Workout program is unavailable");
  const input = workoutSessionSchema.parse({
    dayKey: draft.dayKey,
    templateVersion,
    startedAt: draft.startedAt,
    completedAt,
    exercises,
  });
  if (!input.exercises.some((exercise) => exercise.sets.some((set) => set.completed))) {
    throw new Error("Log at least one set to finish your workout.");
  }
  const workout: WorkoutSessionRecord = {
    id: draft.id,
    dayKey: draft.dayKey,
    templateVersion: input.templateVersion ?? templateVersion,
    startedAt: draft.startedAt,
    completedAt,
    status: "completed",
    exercises,
  };
  if (!await saveLocalWorkout(draft.userId, workout, "workout.create", { input, id: draft.id }, draft)) {
    throw new Error("Could not finish the workout. Your saved sets are still on this device.");
  }
  invalidateList();
  queryClient.setQueryData(queryKeys.workout(draft.userId, workout.id), workout);
  queryClient.setQueryData<WorkoutSessionRecord[]>(queryKeys.workouts(draft.userId), (rows = []) => [
    workout, ...rows.filter((row) => row.id !== workout.id),
  ]);
  void syncPendingMutations(draft.userId);
  return workout;
}

export async function createWorkout(input: SaveWorkoutInput): Promise<WorkoutSessionRecord> {
  invalidateList();
  const payload = workoutSessionSchema.parse(input);
  const user = await requireAuthenticatedUser();
  const programs = await loadWorkoutPrograms();
  const templateVersion = payload.templateVersion ?? programForDate(programs, payload.startedAt)?.version;
  if (templateVersion == null) throw new Error("Workout program is unavailable");
  const template = programDay(programs, templateVersion, payload.dayKey);
  if (!template) throw new Error("Workout day is unavailable");
  const localWorkout: WorkoutSessionRecord = {
    id: newMutationId(),
    dayKey: payload.dayKey,
    templateVersion,
    startedAt: payload.startedAt.toISOString(),
    completedAt: (payload.completedAt ?? new Date()).toISOString(),
    status: "completed",
    notes: payload.notes,
    exercises: template.exercises.map((exercise) => ({
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      prescribedSets: exercise.sets,
      sets: payload.exercises.find((entry) => entry.exerciseId === exercise.id)?.sets ?? [],
    })),
  };
  if (await saveLocalWorkout(user.id, localWorkout, "workout.create", { input: payload, id: localWorkout.id })) {
    queryClient.setQueryData(queryKeys.workout(user.id, localWorkout.id), localWorkout);
    queryClient.setQueryData<WorkoutSessionRecord[]>(queryKeys.workouts(user.id), (rows = []) => [localWorkout, ...rows.filter((row) => row.id !== localWorkout.id)]);
    void syncPendingMutations(user.id);
    return localWorkout;
  }
  const supabase = getSupabaseClient();
  const day = template;

  const { data: session, error: sessionError } = await supabase
    .from("workout_sessions")
    .insert({
      user_id: user.id,
      day_key: payload.dayKey,
      template_version: templateVersion,
      started_at: payload.startedAt.toISOString(),
      completed_at: (payload.completedAt ?? new Date()).toISOString(),
      status: "completed",
      notes: payload.notes ?? null,
    })
    .select("id, day_key, template_version, started_at, completed_at, status, notes")
    .single();

  if (sessionError || !session) {
    throw sessionError ?? new Error("Failed to create workout session");
  }

  const setRows = day.exercises.flatMap((exercise) => {
    const sets =
      payload.exercises.find((entry) => entry.exerciseId === exercise.id)?.sets ?? [];
    return sets.map((set) => ({
      session_id: session.id,
      user_id: user.id,
      exercise_id: exercise.id,
      exercise_name: exercise.name,
      prescribed_sets: exercise.sets,
      exercise_order: day.exercises.findIndex((item) => item.id === exercise.id) + 1,
      set_number: set.setNumber,
      weight: set.weight,
      repetitions: set.repetitions,
      actual_rir: set.actualRIR ?? null,
      completed: set.completed,
    }));
  });

  if (setRows.length > 0) {
    const { error: setsError } = await supabase.from("workout_sets").insert(setRows);
    if (setsError) {
      await supabase.from("workout_sessions").delete().eq("id", session.id);
      throw setsError;
    }
  }

  const created = await getWorkoutById(session.id);
  if (!created) throw new Error("Workout session created but could not be reloaded");
  invalidateList();
  return created;
}

export async function updateWorkout(
  id: string,
  input: SaveWorkoutInput
): Promise<WorkoutSessionRecord> {
  invalidateList();
  const payload = workoutSessionSchema.parse(input);
  const user = await requireAuthenticatedUser();
  const existing = await getWorkoutById(id);
  if (!existing) throw new Error("Workout not found");
  const programs = await loadWorkoutPrograms();
  const templateVersion = existing.templateVersion;
  const template = programDay(programs, templateVersion, existing.dayKey);
  if (!template) throw new Error("Workout program is unavailable");
  const localWorkout: WorkoutSessionRecord = {
    ...existing,
    startedAt: payload.startedAt.toISOString(),
    completedAt: (payload.completedAt ?? new Date()).toISOString(),
    notes: payload.notes,
    exercises: existing.exercises.map((exercise) => ({
      exerciseId: exercise.exerciseId,
      exerciseName: exercise.exerciseName,
      prescribedSets: exercise.prescribedSets,
      sets: payload.exercises.find((entry) => entry.exerciseId === exercise.exerciseId)?.sets ?? [],
    })),
  };
  if (await saveLocalWorkout(user.id, localWorkout, "workout.update", { input: payload, id })) {
    queryClient.setQueryData(queryKeys.workout(user.id, id), localWorkout);
    queryClient.setQueryData<WorkoutSessionRecord[]>(queryKeys.workouts(user.id), (rows = []) => rows.map((row) => row.id === id ? localWorkout : row));
    void syncPendingMutations(user.id);
    return localWorkout;
  }
  const supabase = getSupabaseClient();

  const { error: sessionError } = await supabase
    .from("workout_sessions")
    .update({
      started_at: payload.startedAt.toISOString(),
      completed_at: (payload.completedAt ?? new Date()).toISOString(),
      notes: payload.notes ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (sessionError) throw sessionError;

  const existingMeta = new Map(
    existing.exercises.map((exercise) => [
      exercise.exerciseId,
      { name: exercise.exerciseName, prescribedSets: exercise.prescribedSets },
    ])
  );
  const templateMeta = new Map(
    template.exercises.map((exercise) => [
      exercise.id,
      { name: exercise.name, prescribedSets: exercise.sets },
    ])
  );

  const setRows = payload.exercises.flatMap((entry) => {
    const meta = existingMeta.get(entry.exerciseId) ??
      templateMeta.get(entry.exerciseId) ?? {
        name: entry.exerciseId,
        prescribedSets: entry.sets.length || 1,
      };
    return entry.sets.map((set) => ({
      session_id: id,
      user_id: user.id,
      exercise_id: entry.exerciseId,
      exercise_name: meta.name,
      prescribed_sets: meta.prescribedSets,
      exercise_order: template.exercises.findIndex((exercise) => exercise.id === entry.exerciseId) + 1,
      set_number: set.setNumber,
      weight: set.weight,
      repetitions: set.repetitions,
      actual_rir: set.actualRIR ?? null,
      completed: set.completed,
    }));
  });

  const { error: deleteSetsError } = await supabase
    .from("workout_sets")
    .delete()
    .eq("session_id", id);
  if (deleteSetsError) throw deleteSetsError;

  if (setRows.length > 0) {
    const { error: insertSetsError } = await supabase.from("workout_sets").insert(setRows);
    if (insertSetsError) throw insertSetsError;
  }

  const updated = await getWorkoutById(id);
  if (!updated) throw new Error("Workout not found after update");
  invalidateList();
  return updated;
}

export async function deleteWorkout(id: string): Promise<void> {
  invalidateList();
  const user = await requireAuthenticatedUser();
  if (await deleteLocalWorkout(user.id, id)) {
    queryClient.removeQueries({ queryKey: queryKeys.workout(user.id, id) });
    queryClient.setQueryData<WorkoutSessionRecord[]>(queryKeys.workouts(user.id), (rows = []) => rows.filter((row) => row.id !== id));
    void syncPendingMutations(user.id);
    return;
  }
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("workout_sessions").delete().eq("id", id);
  if (error) throw error;
  invalidateList();
}

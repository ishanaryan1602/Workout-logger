"use client";

import { liveQuery } from "dexie";
import { Dumbbell } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type FormEvent, type Ref } from "react";
import { GLASS_CELL_INPUT_CLASS, GlassDatePill, GlassTableCard, GlassTableRow } from "@/components/glass-table";
import { Badge, Button, Card } from "@/components/ui";
import { WORKOUT_TEMPLATE } from "@/features/workouts/data/template";
import {
  discardWorkoutDraft,
  logDraftSet,
  previousWorkoutSets,
  readWorkoutDraft,
  startWorkoutDraft,
} from "@/features/workouts/draft-repository";
import { finishWorkoutDraft } from "@/features/workouts/repository";
import { isCompletedSetEntry } from "@/features/workouts/schemas";
import { getLocalDatabase, type WorkoutDraft } from "@/lib/local-db";
import { toast } from "@/lib/toast";
import type { DayKey, LoggedSet, WorkoutSessionRecord } from "@/types";

type SetValues = { weight: string; reps: string };

const workoutOptions = [
  { key: "push-a", label: "Push" },
  { key: "pull-a", label: "Pull" },
  { key: "legs-a", label: "Leg A" },
  { key: "legs-b", label: "Leg B" },
] as const;

function splitKey(day: DayKey) {
  if (day === "push-b") return "push-a";
  if (day === "pull-b") return "pull-a";
  return day;
}

const fields = [
  ["weight", "Weight (kg)", "any"],
  ["reps", "Reps", "1"],
] as const;

function DashboardSet({
  number, exerciseName, saved, previous, busy, onLog, onDirty,
}: {
  number: number;
  exerciseName: string;
  saved?: LoggedSet;
  previous?: LoggedSet;
  busy: boolean;
  onLog: (set: LoggedSet) => Promise<boolean>;
  onDirty: (dirty: boolean) => void;
}) {
  const formId = useId();
  const [changes, setChanges] = useState<Partial<SetValues>>({});
  const values = {
    weight: changes.weight ?? (saved ?? previous)?.weight.toString() ?? "",
    reps: changes.reps ?? (saved ?? previous)?.repetitions.toString() ?? "",
  };
  const dirty = Object.keys(changes).length > 0;

  async function log() {
    if (await onLog({
      setNumber: number,
      weight: Number(values.weight),
      repetitions: Number(values.reps),
      actualRIR: saved?.actualRIR,
      completed: true,
    })) setChanges({});
  }

  return (
    <GlassTableRow comfortable>
      {fields.map(([key, label, step]) => (
        <td key={key} className="px-1 py-2">
          <input
            aria-label={`${exerciseName} set ${number} ${label}`}
            type="number"
            min="0"
            step={step}
            inputMode={step === "1" ? "numeric" : "decimal"}
            placeholder={key === "weight" ? "kg" : label}
            value={values[key]}
            required
            disabled={busy}
            className={`${GLASS_CELL_INPUT_CLASS} text-center`}
            onChange={(event) => {
              setChanges({ ...changes, [key]: event.target.value });
              if (saved) onDirty(true);
            }}
            form={formId}
          />
        </td>
      ))}
      <td className="px-1 py-2 text-center">
        <form id={formId} onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (!busy && isCompletedSetEntry(values)) void log();
        }}>
          <Button
            type="submit"
            variant={saved ? "outline" : "primary"}
            className="min-h-10 px-1.5 py-1 text-xs disabled:opacity-50"
            disabled={busy || !isCompletedSetEntry(values) || Boolean(saved && !dirty)}
          >
            {saved ? dirty ? "Update" : "Logged" : "Log set"}
          </Button>
        </form>
      </td>
    </GlassTableRow>
  );
}

export function DashboardWorkout({
  ref, userId, scheduledDay, history, onFinish,
}: {
  ref: Ref<{ openScheduled: () => void }>;
  userId: string;
  scheduledDay: DayKey;
  history: WorkoutSessionRecord[];
  onFinish: (workout: WorkoutSessionRecord) => void;
}) {
  const [draft, setDraft] = useState<WorkoutDraft | null>();
  const [open, setOpen] = useState(false);
  const [endOptions, setEndOptions] = useState(false);
  const [dayOverride, setDayOverride] = useState<DayKey>();
  const actionInProgress = useRef(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [finishedId, setFinishedId] = useState<string>();
  const [syncStatus, setSyncStatus] = useState("Pending sync");
  const previous = useMemo(() => previousWorkoutSets(history), [history]);
  const selectedDay = dayOverride ?? splitKey(scheduledDay);
  const count = draft?.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0) ?? 0;

  useEffect(() => {
    const subscription = liveQuery(() => readWorkoutDraft(userId)).subscribe({
      next: (saved) => setDraft(saved ?? null),
      error: () => setError("Could not open workout storage on this device."),
    });
    return () => subscription.unsubscribe();
  }, [userId]);

  useEffect(() => {
    const db = getLocalDatabase();
    if (!db || !finishedId) return;
    const subscription = liveQuery(() => db.pendingMutations.where("entityId").equals(finishedId).toArray()).subscribe({
      next: (rows) => {
        const pending = rows.find((row) => row.userId === userId && row.kind === "workout.create");
        setSyncStatus(pending?.status === "failed" ? "Sync failed" : pending ? "Pending sync" : "Synced");
      },
      error: () => setSyncStatus("Sync status unavailable"),
    });
    return () => subscription.unsubscribe();
  }, [finishedId, userId]);

  async function run(action: () => Promise<void>) {
    if (actionInProgress.current) return false;
    actionInProgress.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save. Try again.");
      return false;
    } finally {
      actionInProgress.current = false;
      setBusy(false);
    }
  }

  function openWorkout(day: DayKey) {
    void run(async () => {
      setDraft(await startWorkoutDraft(userId, day));
      setEndOptions(false);
      setOpen(true);
    });
  }

  useImperativeHandle(ref, () => ({
    openScheduled() {
      setDayOverride(undefined);
      openWorkout(scheduledDay);
      document.getElementById("dashboard-workout")?.scrollIntoView({ block: "start" });
    },
  }));

  function finish() {
    if (!draft) return;
    void run(async () => {
      const workout = await finishWorkoutDraft(draft);
      setDraft(null);
      setOpen(false);
      setEndOptions(false);
      setDirty(new Set());
      setSyncStatus("Pending sync");
      setFinishedId(workout.id);
      onFinish(workout);
      toast.success("Workout saved", "Added to workout history.");
    });
  }

  return (
    <Card id="dashboard-workout" className="mb-4 scroll-mt-28 overflow-visible border-purple/40 p-4 has-[[data-date-actions-open=true]]:z-40 sm:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-medium text-ink">
          <Dumbbell className="h-4 w-4 text-purple" aria-hidden="true" />
          {draft ? WORKOUT_TEMPLATE[draft.dayKey].label : "Workout logger"}
        </h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            role="switch"
            className="h-5 w-5 accent-purple"
            checked={Boolean(draft)}
            disabled={busy || draft === undefined}
            onChange={(event) => {
              if (!event.target.checked) {
                setEndOptions(true);
                return;
              }
              openWorkout(dayOverride ?? scheduledDay);
            }}
          />
          I’m working out
        </label>
      </div>

      {draft === null && (
        <GlassDatePill
          date={new Date()}
          title="Choose workout"
          label={workoutOptions.find(({ key }) => key === selectedDay)?.label}
          actions={workoutOptions.map(({ key, label }) => (
            <Button
              key={key}
              variant="outline"
              className="h-10 w-full"
              aria-pressed={selectedDay === key}
              disabled={busy}
              onClick={() => setDayOverride(key)}
            >
              {label}
            </Button>
          ))}
        />
      )}

      {draft && (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Badge tone="positive">{count} {count === 1 ? "set" : "sets"} saved on device</Badge>
          {!open && <Button onClick={() => setOpen(true)}>Resume workout</Button>}
        </div>
      )}

      {draft && endOptions && (
        <div role="group" aria-label="Active workout options" className="mt-3 flex flex-wrap gap-2">
          <Button disabled={busy || !count || dirty.size > 0} onClick={finish}>Finish workout</Button>
          <Button variant="outline" disabled={busy} onClick={() => {
            setEndOptions(false);
            setOpen(false);
            setDirty(new Set());
          }}>Keep draft</Button>
          <Button variant="outline" disabled={busy} className="text-negative" onClick={() => void run(async () => {
            await discardWorkoutDraft(draft);
            setDraft(null);
            setOpen(false);
            setEndOptions(false);
            setDirty(new Set());
          })}>Discard draft</Button>
        </div>
      )}

      {draft && open && (
        <div className="mt-4 space-y-4">
          <p className="text-xs text-muted">Previous weights and reps are prefilled when available. Tap Log set to record what you did.</p>
          {draft.exercises.map((exercise) => (
            <section key={exercise.exerciseId} aria-label={exercise.exerciseName}>
              <h3 className="mb-2 text-sm font-medium text-ink">{exercise.exerciseName}</h3>
              <GlassTableCard columns={3} tableClassName="dashboard-workout-table">
                {Array.from({ length: exercise.prescribedSets }, (_, index) => {
                  const number = index + 1;
                  const saved = exercise.sets.find((set) => set.setNumber === number);
                  const rowId = `${exercise.exerciseId}-${number}`;
                  const setDirtyRow = (value: boolean) => setDirty((rows) => {
                    const next = new Set(rows);
                    if (value) next.add(rowId);
                    else next.delete(rowId);
                    return next;
                  });
                  return <DashboardSet
                    key={`${draft.id}-${rowId}`}
                    number={number}
                    exerciseName={exercise.exerciseName}
                    saved={saved}
                    previous={previous.get(exercise.exerciseId)?.get(number)}
                    busy={busy}
                    onDirty={setDirtyRow}
                    onLog={(set) => run(async () => {
                      setDraft(await logDraftSet(draft, exercise.exerciseId, set));
                      setDirtyRow(false);
                    })}
                  />;
                })}
              </GlassTableCard>
            </section>
          ))}
          {dirty.size > 0 && <p className="text-xs text-caution">Tap Update on edited sets before finishing.</p>}
          {!endOptions && <Button disabled={busy || !count || dirty.size > 0} onClick={finish}>Finish workout</Button>}
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-negative">{error}</p>}
      {finishedId && !draft && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span role="status"><Badge tone={syncStatus === "Synced" ? "positive" : "caution"}>{syncStatus}</Badge></span>
          <Link className="text-sm font-medium text-purple" href="/training?section=workout-history">View workout history</Link>
        </div>
      )}
    </Card>
  );
}

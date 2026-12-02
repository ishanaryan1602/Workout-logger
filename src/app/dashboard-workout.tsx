"use client";

import { liveQuery } from "dexie";
import { CheckCircle, CalendarDays, Dumbbell } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type Ref } from "react";
import { GLASS_CELL_INPUT_CLASS, GlassDatePill, GlassExerciseLabel, GlassTableCard, GlassTableRow } from "@/components/glass-table";
import { Badge, Button, Card } from "@/components/ui";
import { isSameDay, addDays } from "date-fns";
import {
  getWorkoutTemplate,
  getWorkoutTemplateForDate,
  upcomingScheduledWorkout,
  workoutKeyForDate,
} from "@/features/workouts/data/template";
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
import { scrollPageToTop } from "@/lib/route-loader";
import { toast } from "@/lib/toast";
import type { DayKey, LoggedSet, WorkoutSessionRecord } from "@/types";

type SetValues = { weight: string; reps: string };

const workoutOptions = [
  { key: "push-a", label: "Push" },
  { key: "pull-a", label: "Pull" },
  { key: "legs-a", label: "Legs + Shoulders" },
  { key: "push-b", label: "Push + Quads" },
  { key: "pull-b", label: "Pull + Hamstrings + Shoulders" },
] as const;

function splitKey(day: DayKey) {
  return day;
}

const fields = [
  ["weight", "Weight (kg)", "any"],
  ["reps", "Reps", "1"],
] as const;

function slideFooter(actions: HTMLDivElement | null, showFinish: boolean, instant = false) {
  if (!actions) return;
  actions.scrollTo({
    left: showFinish ? 0 : actions.scrollWidth - actions.clientWidth,
    behavior: instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
  });
}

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
  const switchId = useId();
  const [draft, setDraft] = useState<WorkoutDraft | null>();
  const [open, setOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const restoredDraftId = useRef<string | null>(null);
  const presentationKey = `form:workout-presentation:${userId}`;
  const footerActionsRef = useRef<HTMLDivElement>(null);
  const finishEndRef = useRef<HTMLDivElement>(null);
  const [finishDocked, setFinishDocked] = useState(true);
  const previousFinishDocked = useRef(true);
  const [dayOverride, setDayOverride] = useState<DayKey>();
  const actionInProgress = useRef(false);
  const scrollAfterDiscard = useRef(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [finishedId, setFinishedId] = useState<string>();
  const [syncStatus, setSyncStatus] = useState("Pending sync");
  const previous = useMemo(() => previousWorkoutSets(history), [history]);
  const selectedDay = dayOverride ?? splitKey(scheduledDay);
  const hasDraft = Boolean(draft);
  const isWorkingOut = hasDraft && open && !paused;
  const count = draft?.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0) ?? 0;

  useEffect(() => {
    const subscription = liveQuery(() => readWorkoutDraft(userId)).subscribe({
      next: (saved) => {
        if (saved && restoredDraftId.current !== saved.id) {
          restoredDraftId.current = saved.id;
          let paused = false;
          try { paused = sessionStorage.getItem(presentationKey) === saved.id; } catch {}
          setOpen(true);
          setPaused(paused);
        } else if (!saved) {
          restoredDraftId.current = null;
        }
        setDraft(saved ?? null);
      },
      error: () => setError("Could not open workout storage on this device."),
    });
    return () => subscription.unsubscribe();
  }, [userId, presentationKey]);

  useEffect(() => {
    if (!draft || !open) return;
    try {
      if (paused) sessionStorage.setItem(presentationKey, draft.id);
      else sessionStorage.removeItem(presentationKey);
    } catch {}
  }, [draft, open, paused, presentationKey]);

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

  useEffect(() => {
    if (!hasDraft || !finishEndRef.current) return;
    const observer = new IntersectionObserver(([entry]) => setFinishDocked(!entry.isIntersecting), { threshold: 1 });
    observer.observe(finishEndRef.current);
    return () => observer.disconnect();
  }, [hasDraft]);

  useLayoutEffect(() => {
    const returnedToFloating = finishDocked && !previousFinishDocked.current;
    previousFinishDocked.current = finishDocked;
    if (hasDraft && finishDocked) slideFooter(footerActionsRef.current, isWorkingOut, returnedToFloating);
  }, [hasDraft, isWorkingOut, finishDocked]);

  useLayoutEffect(() => {
    if (busy || draft !== null || !scrollAfterDiscard.current) return;
    scrollAfterDiscard.current = false;
    scrollPageToTop();
  }, [busy, draft]);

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
      setPaused(false);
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
      setPaused(false);
      setDirty(new Set());
      setSyncStatus("Pending sync");
      setFinishedId(workout.id);
      onFinish(workout);
      toast.success("Workout saved", "Added to workout history.");
    });
  }

  const today = new Date();
  const todaySplit = workoutKeyForDate(today);
  const completed = todaySplit ? history.find((workout) =>
    workout.status === "completed" && splitKey(workout.dayKey) === splitKey(todaySplit) &&
    isSameDay(new Date(workout.startedAt), today)
  ) : undefined;
  const next = upcomingScheduledWorkout(addDays(today, 1));
  if (!draft && (completed || !todaySplit)) {
    const sets = completed?.exercises.reduce((sum, exercise) => sum + exercise.sets.filter(set => set.completed).length, 0) ?? 0;
    const exercises = completed?.exercises.filter(exercise => exercise.sets.some(set => set.completed)).length ?? 0;
    return (
      <div id="dashboard-workout" className="mb-4 scroll-mt-28 sm:hidden">
        <Card className="p-4 hover:translate-y-0 hover:border-line/60">
          <div className="flex items-center gap-3">
            <span className="frost-subcard flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              {completed ? <CheckCircle className="h-5 w-5 text-positive" /> : <CalendarDays className="h-5 w-5 text-muted" />}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-ink">{completed ? "Workout completed" : "Rest day"}</h2>
          <p className="text-xs text-muted">{completed ? `${getWorkoutTemplate(completed.templateVersion === 2 ? 2 : 1)[completed.dayKey].label.replace(" workout", "")} · ${exercises} exercises · ${sets} sets` : "No workout scheduled today"}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-line/55 pt-3">
            <span className="text-xs font-medium text-muted">Next workout</span>
            <Badge>{getWorkoutTemplateForDate(next.date)[next.dayKey].label.replace(" workout", "")}</Badge>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div id="dashboard-workout" data-workout-active={Boolean(draft)} className={`mb-4 scroll-mt-28 sm:hidden ${draft && !open ? "flex min-h-[calc(100dvh-8rem)] flex-col" : ""}`}>
      <Card className="overflow-visible border-line/60 p-4 hover:translate-y-0 hover:border-line/60 has-[[data-date-actions-open=true]]:z-40">
        <div className="flex items-center gap-3">
          <span className="frost-subcard flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink">
            <Dumbbell className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 flex flex-col gap-0.5">
            <h2 className="text-sm font-semibold leading-tight text-ink">
              {draft ? getWorkoutTemplateForDate(new Date(draft.startedAt))[draft.dayKey].label : "Workout logger"}
            </h2>
            <label htmlFor={switchId} className="cursor-pointer text-xs leading-tight text-muted">I’m working out</label>
          </div>
          <label className="relative inline-flex min-h-11 w-20 shrink-0 cursor-pointer items-center justify-center">
            <input
              id={switchId}
              aria-label="I’m working out"
              type="checkbox"
              role="switch"
              className="peer absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
              checked={isWorkingOut}
              disabled={busy || draft === undefined}
              onChange={(event) => {
                if (!event.target.checked) {
                  setPaused(true);
                  window.dispatchEvent(new Event("form:open-workout-actions"));
                  return;
                }
                if (draft) {
                  setOpen(true);
                  setPaused(false);
                } else {
                  openWorkout(dayOverride ?? scheduledDay);
                }
              }}
            />
            <span aria-hidden="true" className="pointer-events-none relative h-6 w-11 rounded-full border border-line bg-muted/20 after:absolute after:left-0.5 after:top-0.5 after:h-[18px] after:w-[18px] after:rounded-full after:bg-ink/75 after:content-[''] peer-checked:border-transparent peer-checked:bg-purple peer-checked:after:translate-x-5 peer-checked:after:bg-white peer-focus-visible:ring-2 peer-focus-visible:ring-purple peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-paper peer-disabled:opacity-50 motion-safe:transition-colors motion-safe:after:transition-transform" />
          </label>
        </div>

        {draft === null && (
          <div className="mt-3 grid grid-cols-2 items-center border-t border-line/55 pt-3">
            <span className="text-xs font-medium text-muted">Workout split</span>
            <GlassDatePill
              date={new Date()}
              title="Choose workout"
              align="end"
              label={workoutOptions.find(({ key }) => key === selectedDay)?.label}
              actions={workoutOptions.map(({ key, label }) => (
                <Button
                  key={key}
                  variant="outline"
                  className="h-10 w-full px-2"
                  aria-pressed={selectedDay === key}
                  disabled={busy}
                  onClick={() => setDayOverride(key)}
                >
                  {label}
                </Button>
              ))}
            />
          </div>
        )}

        {draft && (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Badge tone="positive">{count} {count === 1 ? "set" : "sets"} saved on device</Badge>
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

      {draft && open && (
        <div className="mt-4">
          <p className="mb-4 text-center text-xs text-muted">Previous weights and reps are prefilled when available. Tap Log set to record what you did.</p>
          {draft.exercises.map((exercise, index) => {
            const revealStyle = { "--exercise-reveal-delay": `${index * 180}ms` } as CSSProperties;
            const finisher = getWorkoutTemplateForDate(new Date(draft.startedAt))[draft.dayKey].exercises.find(({ id }) => id === exercise.exerciseId)?.finisher;
            return (
              <section key={exercise.exerciseId} aria-label={exercise.exerciseName} className="workout-page-exercises">
                <GlassExerciseLabel name={exercise.exerciseName} first={index === 0} style={revealStyle} />
                <GlassTableCard
                  columns={3}
                  style={revealStyle}
                  tableClassName="dashboard-workout-table"
                  footer={finisher && (
                    <p className="border-t border-line/55 px-4 py-2.5 text-xs leading-5 text-caution">{finisher}</p>
                  )}
                >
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
                      busy={busy || paused}
                      onDirty={setDirtyRow}
                      onLog={(set) => run(async () => {
                        setDraft(await logDraftSet(draft, exercise.exerciseId, set));
                        setDirtyRow(false);
                      })}
                    />;
                  })}
                </GlassTableCard>
              </section>
            );
          })}
          {dirty.size > 0 && <p className="mt-4 text-xs text-caution">Tap Update on edited sets before finishing.</p>}
        </div>
      )}

      {draft && (
        <>
          {!open && <div className="grow" aria-hidden="true" />}
          <div className="dashboard-mobile-actions workout-finish-actions hidden" data-docked={false}>
            <div
              ref={footerActionsRef}
              role="group"
              aria-label="Workout actions"
              className="workout-draft-actions"
            >
              <span aria-hidden="true" className="workout-action-branch" data-joins="false" data-connected={open} />
              <Button data-no-press data-workout-action="finish" className="dashboard-footer-action snap-start disabled:opacity-70" disabled={busy || !count || dirty.size > 0} onClick={finish}>
                Finish workout
              </Button>
              <Button data-no-press data-workout-action="resume" variant="outline" className="dashboard-footer-action snap-start" disabled={busy} onClick={() => {
                setPaused(false);
                setOpen(true);
                if (isWorkingOut) slideFooter(footerActionsRef.current, true);
              }}>Resume workout</Button>
              <Button data-no-press data-workout-action="discard" variant="outline" className="dashboard-footer-action snap-end text-negative" disabled={busy} onClick={() => void run(async () => {
                await discardWorkoutDraft(draft);
                scrollAfterDiscard.current = true;
                setDraft(null);
                setOpen(false);
                setPaused(false);
                setDirty(new Set());
              })}>Discard draft</Button>
              <span aria-hidden="true" className="workout-action-branch" data-joins="true" />
            </div>
          </div>
          <div className="hidden" aria-hidden="true" />
          <div ref={finishEndRef} className="hidden" aria-hidden="true" />
        </>
      )}
    </div>
  );
}

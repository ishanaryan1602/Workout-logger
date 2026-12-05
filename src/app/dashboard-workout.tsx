"use client";

import { liveQuery } from "dexie";
import { CheckCircle, CalendarDays, Dumbbell } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type Ref } from "react";
import { GlassExerciseLabel, GlassSetCells, GlassTableCard, GlassTableRow } from "@/components/glass-table";
import { Badge, Button, Card } from "@/components/ui";
import { isSameDay, addDays } from "date-fns";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import {
  discardWorkoutDraft,
  logDraftSet,
  removeDraftSet,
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

function splitKey(day: DayKey) {
  return day;
}

function slideFooter(actions: HTMLDivElement | null, showFinish: boolean, instant = false) {
  if (!actions) return;
  actions.scrollTo({
    left: showFinish ? 0 : actions.scrollWidth - actions.clientWidth,
    behavior: instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
  });
}

function DashboardSet({
  number, exerciseName, saved, previous, busy, onType,
}: {
  number: number;
  exerciseName: string;
  saved?: LoggedSet;
  previous?: LoggedSet;
  busy: boolean;
  onType: (values: { weight: string; reps: string }) => void;
}) {
  const [changes, setChanges] = useState<Partial<SetValues>>({});
  // Last session's numbers are only hints: nothing is saved unless it is typed.
  const values = {
    weight: changes.weight ?? saved?.weight.toString() ?? "",
    reps: changes.reps ?? saved?.repetitions.toString() ?? "",
  };

  return (
    <GlassTableRow comfortable>
      <GlassSetCells
        label={`${exerciseName} set ${number}`}
        values={values}
        placeholders={{ weight: previous?.weight.toString(), reps: previous?.repetitions.toString() }}
        disabled={busy}
        onChange={(change) => {
          setChanges({ ...changes, ...change });
          onType({ ...values, ...change });
        }}
      />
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
  const { current, dayForDate, next, loading: planLoading } = useWorkoutProgram();
  const program = current(new Date());
  const previous = useMemo(() => previousWorkoutSets(history), [history]);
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

  // The reminder's "Log now" asks for this switch to turn on, possibly from another page.
  useEffect(() => {
    if (draft === undefined || planLoading) return;
    const start = () => {
      if (!sessionStorage.getItem("form:start-workout")) return;
      sessionStorage.removeItem("form:start-workout");
      if (draft) { setOpen(true); setPaused(false); } else openWorkout(scheduledDay);
      document.getElementById("dashboard-workout")?.scrollIntoView({ block: "start" });
    };
    start();
    window.addEventListener("form:start-workout", start);
    return () => window.removeEventListener("form:start-workout", start);
  });

  // One write at a time; the same set number is replaced, never added again.
  const saving = useRef(Promise.resolve());
  const savedTimer = useRef<number>(undefined);
  function saveRow(exerciseId: string, setNumber: number, values: { weight: string; reps: string }) {
    const complete = isCompletedSetEntry(values);
    const rowId = `${exerciseId}-${setNumber}`;
    setDirty((rows) => {
      const next = new Set(rows);
      if (!complete && (values.weight || values.reps)) next.add(rowId);
      else next.delete(rowId);
      return next;
    });
    const task = saving.current.then(async () => {
      const latest = await readWorkoutDraft(userId);
      if (!latest) return;
      const saved = latest.exercises.find((exercise) => exercise.exerciseId === exerciseId)?.sets.find((set) => set.setNumber === setNumber);
      if (!complete && !saved) return;
      window.clearTimeout(savedTimer.current);
      window.dispatchEvent(new CustomEvent("form:draft-saving", { detail: true }));
      setDraft(complete
        ? await logDraftSet(latest, exerciseId, { setNumber, weight: Number(values.weight), repetitions: Number(values.reps), actualRIR: saved?.actualRIR, completed: true })
        : await removeDraftSet(latest, exerciseId, setNumber));
    }).catch((failure) => setError(failure instanceof Error ? failure.message : "Could not save. Try again."))
      .finally(() => {
        if (saving.current !== task) return;
        // The write takes milliseconds, so the spinner is held long enough to be seen.
        window.clearTimeout(savedTimer.current);
        savedTimer.current = window.setTimeout(() => window.dispatchEvent(new CustomEvent("form:draft-saving", { detail: false })), 600);
      });
    saving.current = task;
  }

  function finish() {
    if (!draft) return;
    void run(async () => {
      await saving.current;
      const workout = await finishWorkoutDraft((await readWorkoutDraft(userId)) ?? draft);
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
  const todaySplit = dayForDate(today)?.dayKey;
  const completed = todaySplit ? history.find((workout) =>
    workout.status === "completed" && splitKey(workout.dayKey) === splitKey(todaySplit) &&
    isSameDay(new Date(workout.startedAt), today)
  ) : undefined;
  const nextWorkout = next(addDays(today, 1));
  if (planLoading || !program) return null;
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
          <p className="text-xs text-muted">{completed ? `${program.days[completed.dayKey]?.label ?? completed.dayKey} · ${exercises} exercises · ${sets} sets` : "No workout scheduled today"}</p>
            </div>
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
              {draft ? program.days[draft.dayKey]?.label ?? draft.dayKey : "Workout logger"}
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
          <p className="mb-4 text-center text-xs text-muted">Faded numbers show last time. A set saves once you type both kg and reps.</p>
          {draft.exercises.map((exercise, index) => {
            const revealStyle = { "--exercise-reveal-delay": `${index * 180}ms` } as CSSProperties;
            const programExercise = program.days[draft.dayKey]?.exercises.find(({ id }) => id === exercise.exerciseId);
            const finisher = programExercise?.finisher;
            const exerciseName = programExercise?.name ?? exercise.exerciseName;
            return (
              <section key={exercise.exerciseId} aria-label={exerciseName} className="workout-page-exercises">
                <GlassExerciseLabel name={exerciseName} first={index === 0} style={revealStyle} />
                <GlassTableCard
                  columns={2}
                  style={revealStyle}
                  footer={finisher && (
                    <p className="border-t border-line/55 px-4 py-2.5 text-xs leading-5 text-caution">{finisher}</p>
                  )}
                >
                  {Array.from({ length: exercise.prescribedSets }, (_, index) => {
                    const number = index + 1;
                    const saved = exercise.sets.find((set) => set.setNumber === number);
                    return <DashboardSet
                      key={`${draft.id}-${exercise.exerciseId}-${number}`}
                      number={number}
                      exerciseName={exerciseName}
                      saved={saved}
                      previous={previous.get(exercise.exerciseId)?.get(number)}
                      busy={busy || paused}
                      onType={(values) => saveRow(exercise.exerciseId, number, values)}
                    />;
                  })}
                </GlassTableCard>
              </section>
            );
          })}
          {dirty.size > 0 && <p className="mt-4 text-xs text-caution">Fill both kg and reps, or clear the row, before finishing.</p>}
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
                Finish session
              </Button>
              <Button data-no-press data-workout-action="resume" variant="outline" className="dashboard-footer-action snap-start" disabled={busy} onClick={() => {
                setPaused(false);
                setOpen(true);
                if (isWorkingOut) slideFooter(footerActionsRef.current, true);
              }}>Resume session</Button>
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

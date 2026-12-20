"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import type { ProgramExercise as ExerciseTemplate } from "@/features/workouts/data/program-repository";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { isCompletedSetEntry } from "@/features/workouts/schemas";
import { muscleSetBreakdown } from "@/features/workouts/data/muscles";
import { useSetHints } from "@/features/workouts/use-set-hints";
import { createWorkout, finishWorkoutDraft, getWorkoutById, updateWorkout } from "@/features/workouts/repository";
import { logDraftSet, readWorkoutDraft, removeDraftSet, startWorkoutDraft } from "@/features/workouts/draft-repository";
import { useAuth } from "@/components/auth-provider";
import { notifyRouteNavigation, scrollPageToTop } from "@/lib/route-loader";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { DayKey } from "@/types";
import { CancelButton, RecordDateHeading } from "@/components/ui";
import {
  GlassSetCells,
  GlassExerciseLabel,
  GlassTableCard,
  GlassTableConnector,
  GlassTableRow,
  useCardScrollSnap,
  useScrollBottomSpace,
} from "@/components/glass-table";
import {
  MuscleSetBreakdownCard,
  WorkoutCompletionCard,
} from "@/components/workout-aside-cards";

type SetEntryState = {
  weight: string;
  reps: string;
  rir: string;
};

function buildInitialEntries(exercises: ExerciseTemplate[]): Record<string, SetEntryState[]> {
  return Object.fromEntries(
    exercises.map((exercise) => [
      exercise.id,
      Array.from({ length: exercise.sets }, () => ({
        weight: "",
        reps: "",
        rir: "",
      })),
    ])
  );
}

function countCompletedSets(sets: SetEntryState[] | undefined) {
  if (!sets) return 0;
  return sets.filter(isCompletedSetEntry).length;
}

export function SessionForm({ dayKey, exercises, selectedDate, editId }: { dayKey: string; exercises: ExerciseTemplate[]; selectedDate?: string; editId?: string }) {
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    scrollPageToTop(scrollRef.current);
  }, [selectedDate, editId]);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [activeExerciseId, setActiveExerciseId] = useState(exercises[0]?.id ?? "");
  const [entries, setEntries] = useState<Record<string, SetEntryState[]>>(() => buildInitialEntries(exercises));
  const hint = useSetHints();
  // A new session for today shares the dashboard's on-device draft, so it survives leaving the app.
  // shortcut: back-dated logs and edits stay unsaved until Save; give drafts a date to cover them.
  const userId = useAuth().user?.id;
  const persist = Boolean(userId) && !editId && (!selectedDate || selectedDate === format(new Date(), "yyyy-MM-dd"));
  const writes = useRef(Promise.resolve());
  const warnedBusy = useRef(false);
  const bottomSpace = useScrollBottomSpace(scrollRef, ".workout-table-card:last-of-type", exercises.length);
  useCardScrollSnap(scrollRef, ".workout-table-card", exercises.length);

  useEffect(() => {
    setEntries((prev) => {
      const next = buildInitialEntries(exercises);
      for (const exercise of exercises) {
        if (prev[exercise.id]) {
          next[exercise.id] = next[exercise.id].map((blank, idx) => prev[exercise.id][idx] ?? blank);
        }
      }
      return next;
    });
  }, [exercises]);

  useEffect(() => {
    if (!persist || !userId) return;
    let cancelled = false;
    void (async () => {
      try {
        const draft = await readWorkoutDraft(userId);
        if (cancelled || draft?.dayKey !== dayKey) return;
        setEntries((prev) => {
          const next = { ...prev };
          for (const saved of draft.exercises) {
            if (!next[saved.exerciseId]) continue;
            next[saved.exerciseId] = next[saved.exerciseId].map((blank, index) => {
              const set = saved.sets.find((entry) => entry.setNumber === index + 1);
              return set ? { weight: String(set.weight), reps: String(set.repetitions), rir: set.actualRIR != null ? String(set.actualRIR) : "" } : blank;
            });
          }
          return next;
        });
      } catch { /* storage unavailable: the form still works, just without persistence */ }
    })();
    return () => { cancelled = true; };
  }, [persist, userId, dayKey]);

  useEffect(() => {
    const syncSelection = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (exercises.some((exercise) => exercise.id === id)) setActiveExerciseId(id);
    };
    window.addEventListener("workout:select", syncSelection);
    return () => window.removeEventListener("workout:select", syncSelection);
  }, [exercises]);

  useEffect(() => {
    if (!editId) return;
    void getWorkoutById(editId)
      .then((workout) => {
        if (!workout) {
          setMessage("Could not load this workout.");
          return;
        }
        const fetched = Object.fromEntries(
          workout.exercises.map((exercise) => [exercise.exerciseId, exercise.sets])
        );
        setEntries(
          Object.fromEntries(
            exercises.map((exercise) => [
              exercise.id,
              Array.from({ length: exercise.sets }, (_, index) => {
                const saved = fetched[exercise.id]?.find((set) => set.setNumber === index + 1 && set.completed);
                return {
                  weight: saved?.weight != null ? String(saved.weight) : "",
                  reps: saved?.repetitions != null ? String(saved.repetitions) : "",
                  rir: saved?.actualRIR != null ? String(saved.actualRIR) : "",
                };
              }),
            ])
          )
        );
      })
      .catch(() => setMessage("Could not load this workout."));
  }, [editId, exercises]);


  // Mobile "Change date" lives in the nav's quick menu, which owns the date card.
  useEffect(() => {
    const act = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== "Change date") return;
      window.dispatchEvent(new CustomEvent("form:open-record-date", { detail: { date: selectedDate || format(new Date(), "yyyy-MM-dd") } }));
    };
    const setDate = (event: Event) => {
      const next = (event as CustomEvent<string>).detail;
      if (!next || next > format(new Date(), "yyyy-MM-dd")) return;
      const query = new URLSearchParams({ date: next });
      if (editId) query.set("edit", editId);
      router.replace(`/workouts/${dayKey}?${query.toString()}`);
    };
    window.addEventListener("form:workout-record-action", act);
    window.addEventListener("form:set-record-date", setDate);
    return () => {
      window.removeEventListener("form:workout-record-action", act);
      window.removeEventListener("form:set-record-date", setDate);
    };
  }, [dayKey, editId, selectedDate, router]);

  function selectExercise(id: string) {
    setActiveExerciseId(id);
    window.dispatchEvent(new CustomEvent("workout:select", { detail: id }));
  }

  // One write at a time, same as the dashboard: a set number is replaced, never added twice.
  function saveDraftRow(exerciseId: string, setNumber: number, row: SetEntryState) {
    if (!userId) return;
    const complete = isCompletedSetEntry(row);
    writes.current = writes.current.then(async () => {
      let draft = await readWorkoutDraft(userId);
      const saved = draft?.exercises.find((exercise) => exercise.exerciseId === exerciseId)?.sets.some((set) => set.setNumber === setNumber);
      if (!complete && !saved) return;
      draft ??= await startWorkoutDraft(userId, dayKey as DayKey);
      if (draft.dayKey !== dayKey) {
        if (!warnedBusy.current) toast.error("Workout in progress", "Finish or discard your other workout on the dashboard first.");
        warnedBusy.current = true;
        return;
      }
      if (complete) {
        await logDraftSet(draft, exerciseId, { setNumber, weight: Number(row.weight), repetitions: Number(row.reps), actualRIR: row.rir ? Number(row.rir) : undefined, completed: true });
      } else {
        await removeDraftSet(draft, exerciseId, setNumber);
      }
    }).catch(() => { toast.error("Progress not saved", "Could not save this set on this device."); });
  }

  function updateSet(exerciseId: string, index: number, patch: Partial<SetEntryState>) {
    if (persist) saveDraftRow(exerciseId, index + 1, { ...(entries[exerciseId]?.[index] ?? { weight: "", reps: "", rir: "" }), ...patch });
    setEntries((prev) => {
      const list = prev[exerciseId] ?? [];
      return {
        ...prev,
        [exerciseId]: list.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
      };
    });
  }

  async function submit(form: FormData) {
    setSaving(true);
    const payloadExercises = exercises.map((exercise) => ({
      exerciseId: exercise.id,
      sets: Array.from({ length: exercise.sets }, (_, index) => {
        const entry = entries[exercise.id]?.[index];
        return {
          setNumber: index + 1,
          weight: Number(entry?.weight || 0),
          repetitions: Number(entry?.reps || 0),
          actualRIR: entry?.rir ? Number(entry.rir) : undefined,
          completed: isCompletedSetEntry(entry),
        };
      }),
    }));
    const workoutDate = String(form.get("startedAt") || format(new Date(), "yyyy-MM-dd"));
    const payload = {
      dayKey: dayKey as DayKey,
      startedAt: new Date(`${workoutDate}T12:00:00`).toISOString(),
      exercises: payloadExercises,
    };
    try {
      await writes.current;
      const draft = persist && userId ? await Promise.resolve().then(() => readWorkoutDraft(userId)).catch(() => undefined) : undefined;
      if (editId) {
        await updateWorkout(editId, payload);
      } else if (draft?.dayKey === dayKey) {
        await finishWorkoutDraft(draft);
      } else {
        await createWorkout(payload);
      }
      toast.success(
        editId ? "Workout updated" : "Workout saved",
        editId ? "Changes saved to workout history." : "Logged to workout history."
      );
      notifyRouteNavigation();
      router.push("/training?section=workout-history");
      return;
    } catch {
      toast.error("Workout not saved", "Could not save workout. Try again.");
      setMessage("Could not save workout. Try again.");
      setSaving(false);
    }
  }

  const totalSets = exercises.reduce((total, exercise) => total + exercise.sets, 0);
  const completedSets = exercises.reduce(
    (total, exercise) => total + countCompletedSets(entries[exercise.id]),
    0
  );
  const breakdown = muscleSetBreakdown(
    exercises.map((exercise) => ({
      catalog: exercise.catalog,
      sets: exercise.sets,
      completedSets: countCompletedSets(entries[exercise.id]),
    }))
  );

  const workoutDate = selectedDate ? new Date(`${selectedDate}T12:00:00`) : new Date();

  const actions = (
    <>
      <span data-workout-form-cancel><CancelButton fallbackHref="/training?section=calendar" disabled={saving} /></span>
      <Link
        href={`/training?section=calendar&workout=${encodeURIComponent(dayKey)}`}
        className="card-btn-secondary hidden h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-medium sm:inline-flex"
      >
        <CalendarDays className="hidden h-4 w-4 sm:block" aria-hidden="true" />
        {editId ? "Change date" : "Choose date"}
      </Link>
      <button
        disabled={saving}
        type="submit"
        className="card-btn inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-medium disabled:cursor-wait disabled:opacity-60"
      >
        {saving ? <span data-mobile-route-loading="true" className="hidden sm:inline">{editId ? "Updating…" : "Saving…"}</span> : editId ? "Update" : "Save"}
      </button>
    </>
  );

  return (
    <form data-workout-log-form action={submit} className="flex min-h-0 w-full flex-1 flex-col justify-between pb-0">
      <input type="hidden" name="startedAt" value={selectedDate || format(new Date(), "yyyy-MM-dd")} />

      <div className="grid min-h-0 flex-1 gap-6 min-[1281px]:grid-cols-[minmax(0,1fr)_22rem]">
        <div ref={scrollRef} className="workout-exercise-scroll workout-page-exercises max-sm:-mx-[22px] -mt-4 min-h-0 overflow-auto max-sm:px-[22px] pt-4 sm:-mx-7 sm:-mt-5 sm:px-7 sm:pt-5" style={{ paddingBottom: bottomSpace }}>
          <div className="measure-reveal pb-5 sm:hidden">
            <RecordDateHeading date={workoutDate} />
          </div>
          {exercises.map((exercise, exerciseIndex) => {
            const isActiveExercise = exercise.id === activeExerciseId;
            const sets = entries[exercise.id] ?? [];
            const revealStyle = { "--exercise-reveal-delay": `${exerciseIndex * 180}ms` } as CSSProperties;

            return (
              <Fragment key={exercise.id}>
                <GlassExerciseLabel name={exercise.name} first={exerciseIndex === 0} style={revealStyle} />
                {exerciseIndex > 0 && (
                  <div className="hidden sm:block"><GlassTableConnector /></div>
                )}
                <GlassTableCard
                  id={exercise.id}
                  style={revealStyle}
                  className="flat-card"
                  divided={false}
                  columns={4}
                  active={isActiveExercise}
                  onSelect={() => selectExercise(exercise.id)}
                  tableClassName="workout-set-table min-w-full min-[1281px]:min-w-[46rem]"
                  footer={
                    exercise.finisher ? (
                      <p className="px-4 py-2.5 text-center text-xs leading-5 text-caution">
                        {exercise.finisher}
                      </p>
                    ) : undefined
                  }
                >
                  {Array.from({ length: exercise.sets }, (_, index) => {
                    const row = sets[index] ?? { weight: "", reps: "", rir: "" };
                    return (
                      <GlassTableRow key={index} comfortable>
                        <td className="hidden px-3 py-3 text-xs font-light text-ink sm:whitespace-nowrap sm:px-4 min-[1281px]:table-cell min-[1281px]:text-sm min-[1281px]:font-normal">
                          {index === 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                              <span className="text-ink">{exercise.name}</span>
                              {exercise.finisher && (
                                <span className="rounded-md bg-caution/10 px-1.5 py-0.5 text-[10px] text-caution">
                                  Finisher
                                </span>
                              )}
                            </div>
                          ) : null}
                        </td>
                        <GlassSetCells label={`${exercise.name} set ${index + 1}`} values={{ weight: row.weight, reps: row.reps, rir: row.rir }} placeholders={{ weight: hint(exercise.id, index + 1)?.weight.toString(), reps: hint(exercise.id, index + 1)?.repetitions.toString() }} weightUnit={exercise.unit} onChange={(change) => updateSet(exercise.id, index, change)} />
                      </GlassTableRow>
                    );
                  })}
                </GlassTableCard>
              </Fragment>
            );
          })}
        </div>
        <aside className="hidden space-y-4 sm:block min-[1281px]:sticky min-[1281px]:top-6 min-[1281px]:pb-16">
          <WorkoutCompletionCard completedSets={completedSets} targetSets={totalSets} />
          <MuscleSetBreakdownCard items={breakdown} />
        </aside>
      </div>

      <div className={cn("workout-action-bar mt-5 shrink-0", !message && "max-sm:hidden")}>
        <div className="hidden flex-wrap items-center justify-end gap-3 sm:flex">{actions}</div>
        {message && (
          <p role="status" className="mt-2 text-right text-xs text-positive">
            {message}
          </p>
        )}
      </div>
    </form>
  );
}

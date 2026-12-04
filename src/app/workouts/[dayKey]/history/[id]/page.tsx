"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { format } from "date-fns";
import { notFound, useRouter } from "next/navigation";
import { DetailLayout } from "@/components/detail-layout";
import { isCompletedSetEntry } from "@/features/workouts/schemas";
import { muscleSetBreakdown } from "@/features/workouts/data/muscles";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { getWorkoutById, updateWorkout, deleteWorkout } from "@/features/workouts/repository";
import { SessionSequence } from "../../session-sequence";
import { CancelButton } from "@/components/ui";
import { cn } from "@/lib/utils";
import { notifyRouteNavigation, scrollPageToTop } from "@/lib/route-loader";
import { toast } from "@/lib/toast";
import type { LoggedExercise, WorkoutSessionRecord } from "@/types";
import {
  GLASS_CELL_INPUT_CLASS,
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
  WorkoutSummaryCard,
} from "@/components/workout-aside-cards";

type DraftSet = { weight: string; reps: string; rir: string };

function historyExerciseName(
  exercise: LoggedExercise,
  templateExercises: Array<{ id: string; name: string }>
) {
  return templateExercises.find((item) => item.id === exercise.exerciseId)?.name ?? exercise.exerciseName;
}

/**
 * Every exercise of the day's program, logged or not, in program order.
 * Dashboard sessions only save exercises with at least one logged set, so skipped
 * exercises are added back here as empty entries (display only; nothing is written).
 * Saved exercises that are no longer in the program are kept at the end.
 */
function withSkippedExercises(
  logged: LoggedExercise[],
  templateExercises: Array<{ id: string; name: string; sets: number }>
): LoggedExercise[] {
  const byId = new Map(logged.map((exercise) => [exercise.exerciseId, exercise]));
  const inProgram = templateExercises.map(
    (item) => byId.get(item.id) ?? { exerciseId: item.id, exerciseName: item.name, prescribedSets: item.sets, sets: [] }
  );
  const extras = logged.filter((exercise) => !templateExercises.some((item) => item.id === exercise.exerciseId));
  return [...inProgram, ...extras];
}

function buildDraftEntries(
  exercises: LoggedExercise[],
  templateExercises: Array<{ id: string; sets: number }>
): Record<string, DraftSet[]> {
  return Object.fromEntries(
    exercises.map((exercise) => {
      const targetLength =
        exercise.prescribedSets || templateExercises.find((item) => item.id === exercise.exerciseId)?.sets || exercise.sets.length;
      const count = Math.max(...exercise.sets.map((set) => set.setNumber), targetLength);
      return [
        exercise.exerciseId,
        Array.from({ length: count }, (_, index) => {
          const saved = exercise.sets.find((set) => set.setNumber === index + 1 && set.completed);
          return {
            weight: saved?.weight != null ? String(saved.weight) : "",
            reps: saved?.repetitions != null ? String(saved.repetitions) : "",
            rir: saved?.actualRIR != null ? String(saved.actualRIR) : "",
          };
        }),
      ];
    })
  );
}

function countCompletedDraftSets(sets: DraftSet[] | undefined) {
  if (!sets) return 0;
  return sets.filter(isCompletedSetEntry).length;
}

export default function WorkoutHistoryDetail({ params }: { params: Promise<{ dayKey: string; id: string }> }) {
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [route, setRoute] = useState<{ dayKey: string; id: string }>();
  const [workout, setWorkout] = useState<WorkoutSessionRecord>();
  const [error, setError] = useState(false);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>();
  const [isEditing, setIsEditing] = useState(false);
  const [hasToggledEdit, setHasToggledEdit] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, DraftSet[]>>({});
  const [draftDate, setDraftDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const reduceMotion = useReducedMotion();
  const { programs, loading: planLoading } = useWorkoutProgram();
  const bottomSpace = useScrollBottomSpace(scrollRef, ".workout-table-card:last-of-type", `${workout?.id}-${isEditing}`);
  useCardScrollSnap(scrollRef, ".workout-table-card", `${workout?.id}-${isEditing}`);

  useEffect(() => {
    const publish = () => window.dispatchEvent(new CustomEvent("form:workout-record-mode",{detail:isEditing}));
    const act = (event: Event) => {
      if (!workout || saving) return;
      const action = (event as CustomEvent<string>).detail;
      if (action === "Delete") {
        setSaving(true);
        void deleteWorkout(workout.id).then(() => {
          window.dispatchEvent(new CustomEvent("form:workout-delete-result",{detail:{success:true}}));
          notifyRouteNavigation();router.push("/training?section=workout-history");
        }).catch(() => {
          setSaving(false);
          window.dispatchEvent(new CustomEvent("form:workout-delete-result",{detail:{success:false}}));
        });
        return;
      }
      if (action === "View" && isEditing) {setIsEditing(false);setHasToggledEdit(true);}
      if (action === "Edit" || action === "Edit session") enterEditMode();
      if (action === "Update" || action === "Update session") void saveEdits();
      if (action === "Change date" && isEditing) window.dispatchEvent(new CustomEvent("form:open-record-date",{detail:{date:format(workoutDate,"yyyy-MM-dd")}}));
      if (action === "Back to history" || action === "Cancel and exit" || action === "Exit" || action === "Exit session") { notifyRouteNavigation(); router.push("/training?section=workout-history"); return; }
      if (action === "Cancel") { if (isEditing) {setIsEditing(false);setHasToggledEdit(true);} else {notifyRouteNavigation();router.push("/training?section=workout-history");} }
    };
    const setDate = (event: Event) => {
      const next = (event as CustomEvent<string>).detail;
      if (isEditing && next) setDraftDate(next);
    };
    window.addEventListener("form:request-workout-record-mode",publish);
    window.addEventListener("form:workout-record-action",act);
    window.addEventListener("form:set-record-date",setDate);
    publish();
    return () => {window.removeEventListener("form:request-workout-record-mode",publish);window.removeEventListener("form:workout-record-action",act);window.removeEventListener("form:set-record-date",setDate);};
  });
  useEffect(() => { void params.then(setRoute); }, [params]);
  useEffect(() => {
    if (!route) return;
    void getWorkoutById(route.id)
      .then((loaded) => {
        if (!loaded) {
          setError(true);
          return;
        }
        const url = new URL(window.location.href);
        if (url.searchParams.get("edit") === "1") {
          const template = programs.find((program) => program.version === loaded.templateVersion)?.days[route.dayKey];
          const templateItems = template?.exercises ?? [];
          setDrafts(buildDraftEntries(withSkippedExercises(loaded.exercises, templateItems), templateItems));
          setDraftDate(format(new Date(loaded.startedAt), "yyyy-MM-dd"));
          setIsEditing(true);
          url.searchParams.delete("edit");
          window.history.replaceState(null, "", url);
        }
        setWorkout(loaded);
        setSelectedExerciseId(loaded.exercises[0]?.exerciseId);
      })
      .catch(() => setError(true));
  }, [programs, route]);
  useEffect(() => {
    const syncSelection = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (workout?.exercises.some((exercise) => exercise.exerciseId === id)) setSelectedExerciseId(id);
    };
    window.addEventListener("workout:select", syncSelection);
    return () => window.removeEventListener("workout:select", syncSelection);
  }, [workout]);

  useLayoutEffect(() => {
    if (workout) scrollPageToTop(scrollRef.current);
  }, [workout?.id]);

  if (error) notFound();
  if (planLoading || !route || !workout) return <div data-mobile-route-loading="true" className="workout-detail mx-auto hidden w-full text-sm text-muted sm:block">Loading workout…</div>;

  const day = programs.find((program) => program.version === workout.templateVersion)?.days[route.dayKey];
  if (!day) return <div className="text-sm text-muted">Workout plan unavailable.</div>;
  const label = day?.label ?? workout.dayKey;
  const workoutDate = isEditing && draftDate ? new Date(`${draftDate}T12:00:00`) : new Date(workout.startedAt);
  const date = format(workoutDate, "d MMM yyyy");
  const templateExercises = day?.exercises ?? [];
  const exercises = withSkippedExercises(workout.exercises, templateExercises);
  const setTarget = exercises.reduce((total, exercise) => total + (exercise.prescribedSets || exercise.sets.length), 0);
  const completedSets = exercises.reduce((total, exercise) => total + exercise.sets.filter((set) => set.completed).length, 0);

  const liveCompletedSets = isEditing
    ? exercises.reduce((total, exercise) => total + countCompletedDraftSets(drafts[exercise.exerciseId]), 0)
    : completedSets;

  const breakdown = muscleSetBreakdown(
        exercises.map((exercise) => {
          return {
            id: exercise.exerciseId,
            sets: exercise.prescribedSets || exercise.sets.length,
            completedSets: isEditing ? countCompletedDraftSets(drafts[exercise.exerciseId]) : exercise.sets.filter((set) => set.completed).length,
          };
        })
      );

  function selectExercise(id: string) {
    setSelectedExerciseId(id);
    window.dispatchEvent(new CustomEvent("workout:select", { detail: id }));
  }

  function enterEditMode() {
    if (!workout) return;
    setDrafts(buildDraftEntries(exercises, templateExercises));
    setDraftDate(format(new Date(workout.startedAt), "yyyy-MM-dd"));
    setStatusMessage("");
    setHasToggledEdit(true);
    setIsEditing(true);
  }

  function updateDraftSet(exerciseId: string, index: number, patch: Partial<DraftSet>) {
    setDrafts((prev) => {
      const list = prev[exerciseId] ?? [];
      return {
        ...prev,
        [exerciseId]: list.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
      };
    });
  }

  async function saveEdits() {
    if (!workout) return;
    setSaving(true);
    setStatusMessage("");

    const savedIds = new Set(workout.exercises.map((exercise) => exercise.exerciseId));
    const hasInput = (entry: DraftSet) => [entry.weight, entry.reps, entry.rir].some((value) => value.trim() !== "");
    const payloadExercises = exercises
      // Skipped exercises are only saved once something is entered for them.
      .filter((exercise) => savedIds.has(exercise.exerciseId) || (drafts[exercise.exerciseId] ?? []).some(hasInput))
      .map((exercise) => {
      const setList = drafts[exercise.exerciseId] ?? [];
      return {
        exerciseId: exercise.exerciseId,
        sets: setList.map((entry, index) => ({
          setNumber: index + 1,
          weight: Number(entry.weight || 0),
          repetitions: Number(entry.reps || 0),
          actualRIR: entry.rir.trim() !== "" ? Number(entry.rir) : undefined,
          completed: isCompletedSetEntry(entry),
        })),
      };
    });

    const originalDateKey = format(new Date(workout.startedAt), "yyyy-MM-dd");
    const nextStartedAt =
      draftDate && draftDate !== originalDateKey
        ? new Date(`${draftDate}T12:00:00`).toISOString()
        : workout.startedAt;

    try {
      await updateWorkout(workout.id, {
        dayKey: workout.dayKey,
        startedAt: nextStartedAt,
        notes: workout.notes,
        exercises: payloadExercises,
      });

      toast.success("Workout updated", "Changes saved to workout history.");
      notifyRouteNavigation();
      router.push("/training?section=workout-history");
    } catch {
      toast.error("Workout not saved", "Could not save changes. Try again.");
      setStatusMessage("Could not save changes. Try again.");
      setSaving(false);
    }
  }

  const swapClass = hasToggledEdit ? "content-swap-in" : "";

  const actions = isEditing ? (
    <>
      <CancelButton fallbackHref="/training?section=workout-history" disabled={saving} />
      <button type="button" data-open-date-picker disabled={saving} className="card-btn-secondary h-10 rounded-xl px-3 text-sm font-medium sm:hidden">
        Change date
      </button>
      <button
        type="button"
        disabled={saving}
        onClick={() => void saveEdits()}
        className="card-btn inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-medium disabled:cursor-wait disabled:opacity-60"
      >
        {saving ? <span data-mobile-route-loading="true" className="hidden sm:inline">Updating…</span> : "Update"}
      </button>
    </>
  ) : (
    <>
      <CancelButton fallbackHref="/training?section=workout-history" />
      <button
        type="button"
        onClick={enterEditMode}
        className="card-btn inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-medium"
      >
        Edit
      </button>
    </>
  );

  return <DetailLayout backHref="/training?section=workout-history" backLabel="Training" breadcrumbSection="Workout history" breadcrumbSectionHref="/training?section=workout-history" currentLabel={label} description={<span key={isEditing ? "edit-desc" : "view-desc"} className={`${swapClass} inline-block`}>{isEditing ? `Edit logged weight, reps, and effort (${liveCompletedSets} of ${setTarget} sets entered).` : `${completedSets} of ${setTarget} prescribed sets logged.`}</span>} breadcrumbTail={date} scrollable sidebar={<SessionSequence exercises={templateExercises} />}>
    <div className="grid min-h-0 flex-1 gap-6 min-[1281px]:grid-cols-[minmax(0,1fr)_22rem]">
      <div ref={scrollRef} className="workout-exercise-scroll workout-page-exercises session-record-exercises max-sm:-mx-[22px] -mt-4 min-h-0 overflow-auto max-sm:px-[22px] pt-4 sm:-mx-7 sm:-mt-5 sm:px-7 sm:pt-5" style={{ paddingBottom: bottomSpace }}>
        {/* Mobile: date as a heading; Change date / Edit / Update live in the nav's quick menu. */}
        <div className="measure-reveal sm:hidden">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted">{format(workoutDate, "EEEE")}</p>
          <h2 className="mt-0.5 truncate text-[1.375rem] font-semibold leading-tight tracking-tight text-ink">
            <time dateTime={format(workoutDate, "yyyy-MM-dd")}>{format(workoutDate, "d MMMM yyyy")}</time>
          </h2>
        </div>

        {/* Mobile view: session summary sits at the top, under the date. */}
        {/* Switching to edit: the card fades and its height collapses, so the list glides up instead of jumping. */}
        <AnimatePresence initial={false}>
          {!isEditing && (
            <motion.div
              key="mobile-summary"
              className="overflow-hidden sm:hidden"
              initial={reduceMotion ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={reduceMotion ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
              transition={{
                height: { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
                opacity: { duration: 0.2, ease: "easeOut" },
              }}
            >
              <div className="measure-reveal pt-3" style={{ "--measure-delay": "60ms" } as CSSProperties}>
                <WorkoutSummaryCard completedSets={completedSets} targetSets={setTarget} items={breakdown} />
                {/* Extra space separates the summary from the exercise list below. */}
                <div aria-hidden="true" className="h-4" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Re-keyed on mode so the cards replay their staggered entrance when switching view/edit. */}
        <div key={isEditing ? "timeline-edit" : "timeline-view"} className="session-timeline sm:contents">
        {exercises.map((exercise, exerciseIndex) => {
          const exerciseName = historyExerciseName(exercise, templateExercises);
          const isActiveExercise = exercise.exerciseId === selectedExerciseId;
          const templateItem = templateExercises.find((item) => item.id === exercise.exerciseId);
          const draftSets = drafts[exercise.exerciseId] ?? [];
          const rowCount = isEditing
            ? draftSets.length
            : Math.max(exercise.prescribedSets, ...exercise.sets.map((set) => set.setNumber));
          const revealStyle = { "--exercise-reveal-delay": `${exerciseIndex * 70}ms` } as CSSProperties;
          const inputClass = cn(GLASS_CELL_INPUT_CLASS, "text-center min-[1281px]:text-right");

          return (
            <div key={exercise.exerciseId} className="session-timeline-item sm:contents">
              <GlassExerciseLabel name={exerciseName} first={exerciseIndex === 0} style={revealStyle} />
              {exerciseIndex > 0 && (
                <div className="hidden sm:block"><GlassTableConnector /></div>
              )}
              <GlassTableCard
                id={exercise.exerciseId}
                style={revealStyle}
                className="history-detail-bordered flat-card"
                columns={4}
                active={isActiveExercise}
                onSelect={() => selectExercise(exercise.exerciseId)}
                tableClassName="workout-set-table min-w-full min-[1281px]:min-w-[46rem]"
                footer={
                  isEditing && templateItem?.finisher ? (
                    <p className="border-t border-line/55 px-4 py-2.5 text-xs leading-5 text-caution">
                      {templateItem.finisher}
                    </p>
                  ) : undefined
                }
              >
                {Array.from({ length: rowCount }, (_, index) => {
                  const savedSet = exercise.sets.find((set) => set.setNumber === index + 1 && set.completed);
                  const draftSet = draftSets[index] ?? { weight: "", reps: "", rir: "" };
                  return (
                    <GlassTableRow key={index + 1} comfortable>
                      <td className="hidden px-3 py-3 text-xs font-light text-ink sm:whitespace-nowrap sm:px-4 min-[1281px]:table-cell min-[1281px]:text-sm min-[1281px]:font-normal">
                        {index === 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span>{exerciseName}</span>
                            {isEditing && templateItem?.finisher && (
                              <span className="rounded-md bg-caution/10 px-1.5 py-0.5 text-[10px] text-caution">
                                Finisher
                              </span>
                            )}
                          </div>
                        ) : null}
                      </td>
                      {isEditing ? (
                        <>
                          <td className="px-1 py-2.5 sm:px-2">
                            <label className="block">
                              <span className="sr-only">{exerciseName} set {index + 1} weight in kg</span>
                              <input
                                name={`${exercise.exerciseId}-weight-${index}`}
                                type="number"
                                min="0"
                                step="0.5"
                                inputMode="decimal"
                                placeholder="kg"
                                value={draftSet.weight}
                                onChange={(event) => updateDraftSet(exercise.exerciseId, index, { weight: event.target.value })}
                                className={inputClass}
                              />
                            </label>
                          </td>
                          <td className="px-1 py-2.5 sm:px-2">
                            <label className="block">
                              <span className="sr-only">{exerciseName} set {index + 1} repetitions</span>
                              <input
                                name={`${exercise.exerciseId}-reps-${index}`}
                                type="number"
                                min="0"
                                placeholder="reps"
                                value={draftSet.reps}
                                onChange={(event) => updateDraftSet(exercise.exerciseId, index, { reps: event.target.value })}
                                className={inputClass}
                              />
                            </label>
                          </td>
                          <td className="px-1 py-2.5 sm:px-2">
                            <label className="block">
                              <span className="sr-only">{exerciseName} set {index + 1} reps in reserve</span>
                              <input
                                name={`${exercise.exerciseId}-rir-${index}`}
                                type="number"
                                min="0"
                                max="5"
                                placeholder="RIR"
                                value={draftSet.rir}
                                onChange={(event) => updateDraftSet(exercise.exerciseId, index, { rir: event.target.value })}
                                className={inputClass}
                              />
                            </label>
                          </td>
                        </>
                      ) : savedSet ? (
                        <>
                          <td className={cn("px-2 py-3 font-sans text-sm tabular-nums text-ink sm:px-4", "text-center min-[1281px]:text-right")}>
                            {savedSet.weight} <span className="text-xs text-muted">kg</span>
                          </td>
                          <td className={cn("px-2 py-3 font-sans text-sm tabular-nums text-ink sm:px-4", "text-center min-[1281px]:text-right")}>
                            {savedSet.repetitions} <span className="text-xs text-muted">reps</span>
                          </td>
                          <td className={cn("px-2 py-3 font-sans text-sm tabular-nums text-ink sm:px-4", "text-center min-[1281px]:text-right")}>
                            {savedSet.actualRIR != null && <>{savedSet.actualRIR} <span className="text-xs text-muted">RIR</span></>}
                          </td>
                        </>
                      ) : (
                        <td colSpan={4} className="px-3 py-3 text-center text-[11px] leading-4 text-muted">
                          Set {index + 1} · Not logged
                        </td>
                      )}
                    </GlassTableRow>
                  );
                })}
              </GlassTableCard>
            </div>
          );
        })}
        </div>
      </div>
      {(
        <aside className={cn("space-y-4 min-[1281px]:sticky min-[1281px]:top-6 min-[1281px]:pb-16", isEditing ? "hidden sm:block" : "hidden")}>
          <div key="edit-completion" className={cn(swapClass, "max-sm:hidden")}>
            <WorkoutCompletionCard completedSets={liveCompletedSets} targetSets={setTarget} />
          </div>
          <div key="edit-breakdown" className={cn(swapClass && `${swapClass} content-swap-delay-1`, "max-sm:hidden")}>
            <MuscleSetBreakdownCard items={breakdown} />
          </div>
        </aside>
      )}
    </div>
    <div className={cn("workout-action-bar flex flex-col items-end", !statusMessage && "max-sm:hidden")}>
      <div className={cn(swapClass, "hidden flex-wrap items-center justify-end gap-3 sm:flex")}>{actions}</div>
      {statusMessage && (
        <p role="status" className={`mt-2 text-right text-xs ${statusMessage.includes("Could not") ? "text-negative" : "text-positive"}`}>
          {statusMessage}
        </p>
      )}
    </div>
  </DetailLayout>;
}

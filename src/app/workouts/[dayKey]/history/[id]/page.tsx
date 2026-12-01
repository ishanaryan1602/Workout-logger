"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { format, addMonths, startOfMonth, startOfWeek, addDays, isSameMonth } from "date-fns";
import { notFound, useRouter } from "next/navigation";
import { DetailLayout } from "@/components/detail-layout";
import { isCompletedSetEntry } from "@/features/workouts/schemas";
import { muscleSetBreakdown } from "@/features/workouts/data/muscles";
import { WORKOUT_TEMPLATE } from "@/features/workouts/data/template";
import { getWorkoutById, updateWorkout, listWorkouts } from "@/features/workouts/repository";
import { SessionSequence } from "../../session-sequence";
import { CancelButton } from "@/components/ui";
import { cn } from "@/lib/utils";
import { notifyRouteNavigation, scrollPageToTop } from "@/lib/route-loader";
import { toast } from "@/lib/toast";
import type { LoggedExercise, WorkoutSessionRecord } from "@/types";
import {
  GLASS_CELL_INPUT_CLASS,
  GlassExerciseLabel,
  GlassDatePill,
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

type DraftSet = { weight: string; reps: string; rir: string };

function historyExerciseName(exercise: LoggedExercise) {
  return exercise.exerciseName;
}

function buildDraftEntries(
  workout: WorkoutSessionRecord,
  templateExercises: Array<{ id: string; sets: number }>
): Record<string, DraftSet[]> {
  return Object.fromEntries(
    workout.exercises.map((exercise) => {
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
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [month, setMonth] = useState(new Date());
  const [loggedDates, setLoggedDates] = useState<string[]>([]);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState({top: 0, right: 0});
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const bottomSpace = useScrollBottomSpace(scrollRef, ".workout-table-card:last-of-type", `${workout?.id}-${isEditing}`);
  useCardScrollSnap(scrollRef, ".workout-table-card", `${workout?.id}-${isEditing}`);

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
          const template = WORKOUT_TEMPLATE[route.dayKey as keyof typeof WORKOUT_TEMPLATE];
          setDrafts(buildDraftEntries(loaded, template?.exercises ?? []));
          setDraftDate(format(new Date(loaded.startedAt), "yyyy-MM-dd"));
          setIsEditing(true);
          url.searchParams.delete("edit");
          window.history.replaceState(null, "", url);
        }
        setWorkout(loaded);
        setSelectedExerciseId(loaded.exercises[0]?.exerciseId);
      })
      .catch(() => setError(true));
  }, [route]);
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
  }, [isEditing, workout?.id]);

  if (error) notFound();
  if (!route || !workout) return <div data-mobile-route-loading="true" className="workout-detail mx-auto hidden w-full text-sm text-muted sm:block">Loading workout…</div>;

  const day = WORKOUT_TEMPLATE[route.dayKey as keyof typeof WORKOUT_TEMPLATE];
  const label = day?.label ?? workout.dayKey;
  const workoutDate = isEditing && draftDate ? new Date(`${draftDate}T12:00:00`) : new Date(workout.startedAt);
  const date = format(workoutDate, "d MMM yyyy");
  const templateExercises = day?.exercises ?? [];
  const setTarget = workout.exercises.reduce((total, exercise) => total + (exercise.prescribedSets || exercise.sets.length), 0);
  const completedSets = workout.exercises.reduce((total, exercise) => total + exercise.sets.filter((set) => set.completed).length, 0);

  const liveCompletedSets = isEditing
    ? workout.exercises.reduce((total, exercise) => total + countCompletedDraftSets(drafts[exercise.exerciseId]), 0)
    : completedSets;

  const breakdown = muscleSetBreakdown(
        workout.exercises.map((exercise) => {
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
    setDrafts(buildDraftEntries(workout, templateExercises));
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

  async function saveEdits(stay = false) {
    if (!workout) return;
    setSaving(true);
    setStatusMessage("");

    const payloadExercises = workout.exercises.map((exercise) => {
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
      const updated = await updateWorkout(workout.id, {
        dayKey: workout.dayKey,
        startedAt: nextStartedAt,
        notes: workout.notes,
        exercises: payloadExercises,
      });

      toast.success("Workout updated", "Changes saved to workout history.");
      if (stay) { setWorkout(updated); setIsEditing(false); setSaving(false); return; }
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
    <div className="mobile-workout-redesign sm:hidden">
      <div className="mw-header">
        <span>{format(workoutDate, "EEEE, d MMMM yyyy")}</span>
        <button ref={triggerRef} type="button" aria-label="Workout controls" className="mw-trigger" onClick={() => { const rect = triggerRef.current!.getBoundingClientRect(); setAnchor({top: rect.top, right: window.innerWidth - rect.right}); setMenu(true); }}>•••</button>
      </div>
      <div className="mw-cards">
        {workout.exercises.map(exercise => <section className="mw-card" key={exercise.exerciseId}>
          <span className="mw-label">{historyExerciseName(exercise)}</span>
          {Array.from({length: isEditing ? (drafts[exercise.exerciseId]?.length ?? 0) : Math.max(exercise.prescribedSets, ...exercise.sets.map(s => s.setNumber))}, (_, index) => {
            const saved = exercise.sets.find(s => s.setNumber === index + 1 && s.completed);
            const draft = drafts[exercise.exerciseId]?.[index];
            return <div className="mw-row" key={index}>
              {isEditing ? <>
                <label><input aria-label={exercise.exerciseName + " weight"} type="number" min="0" step="0.5" inputMode="decimal" value={draft?.weight ?? ""} placeholder="kg" onChange={e => updateDraftSet(exercise.exerciseId,index,{weight:e.target.value})}/><small>kg</small></label>
                <label><input aria-label={exercise.exerciseName + " reps"} type="number" min="0" inputMode="numeric" value={draft?.reps ?? ""} placeholder="reps" onChange={e => updateDraftSet(exercise.exerciseId,index,{reps:e.target.value})}/><small>reps</small></label>
              </> : saved ? <><span>{saved.weight} <small>kg</small></span><span>{saved.repetitions} <small>reps</small></span></> : <span className="mw-unlogged">Set {index+1}<br/>Not logged</span>}
            </div>;
          })}
        </section>)}
      </div>
      {statusMessage && <p role="status">{statusMessage}</p>}
      {menu && createPortal(<div className="mw-overlay sm:hidden" onClick={() => setMenu(false)}>
        <div className="mw-menu-anchor" style={anchor} onClick={e => e.stopPropagation()}>
          <button className="mw-trigger mw-close" aria-label="Close controls" onClick={() => setMenu(false)}>×</button>
          <div className="mw-menu">
            <button disabled={saving} onClick={() => {setMenu(false); if(isEditing) void saveEdits(true); else router.push("/training?section=workout-history");}}>{isEditing ? "Save" : "Back"}</button>
            <button disabled={saving} onClick={() => {setMenu(false); setMonth(workoutDate); setDrawer(true); void listWorkouts().then(rows => setLoggedDates(rows.map(w => format(new Date(w.startedAt),"yyyy-MM-dd")))).catch(() => {});}}>Change date</button>
            <button disabled={saving} onClick={() => {setMenu(false); if(isEditing) {setIsEditing(false); setDrafts({}); setDraftDate("");} else enterEditMode();}}>{isEditing ? "Cancel" : "Edit"}</button>
          </div>
        </div>
      </div>, document.body)}
      {drawer && createPortal(<div className="mw-drawer-backdrop sm:hidden" onClick={() => setDrawer(false)}>
        <div className="mw-drawer" role="dialog" aria-label="Change workout date" onClick={e => e.stopPropagation()}>
          <div className="mw-handle"/>
          <div className="mw-month"><button aria-label="Previous month" onClick={() => setMonth(m => addMonths(m,-1))}>‹</button><strong>{format(month,"MMMM yyyy")}</strong><button aria-label="Next month" onClick={() => setMonth(m => addMonths(m,1))}>›</button></div>
          <div className="mw-calendar">
            {["SUN","MON","TUE","WED","THU","FRI","SAT"].map(d => <small key={d}>{d}</small>)}
            {Array.from({length:42},(_,i) => {const day = addDays(startOfWeek(startOfMonth(month)),i); const key = format(day,"yyyy-MM-dd"); return <button key={key} className={cn(!isSameMonth(day,month) && "mw-outside", key === format(workoutDate,"yyyy-MM-dd") && "mw-selected")} onClick={() => {if(!isEditing) enterEditMode(); setDraftDate(key); setDrawer(false);}}>{day.getDate()}{loggedDates.includes(key) && <i/>}</button>;})}
          </div>
        </div>
      </div>, document.body)}
    </div>
    <div className="hidden sm:grid min-h-0 flex-1 gap-6 min-[1281px]:grid-cols-[minmax(0,1fr)_22rem]">
      <div ref={scrollRef} className="workout-exercise-scroll workout-page-exercises max-sm:-mx-[22px] -mt-4 min-h-0 overflow-auto max-sm:px-[22px] pt-4 sm:-mx-7 sm:-mt-5 sm:px-7 sm:pt-5" style={{ paddingBottom: bottomSpace }}>
        <GlassDatePill
          date={workoutDate}
          title="Workout actions"
          actions={actions}
          onDateSelect={isEditing ? (nextDate) => setDraftDate(format(nextDate, "yyyy-MM-dd")) : undefined}
        />
        {workout.exercises.map((exercise, exerciseIndex) => {
          const exerciseName = historyExerciseName(exercise);
          const isActiveExercise = exercise.exerciseId === selectedExerciseId;
          const templateItem = templateExercises.find((item) => item.id === exercise.exerciseId);
          const draftSets = drafts[exercise.exerciseId] ?? [];
          const rowCount = isEditing
            ? draftSets.length
            : Math.max(exercise.prescribedSets, ...exercise.sets.map((set) => set.setNumber));
          const modeSuffix = hasToggledEdit ? (isEditing ? "edit" : "view") : "init";
          const revealStyle = { "--exercise-reveal-delay": `${exerciseIndex * 180}ms` } as CSSProperties;
          const inputClass = cn(GLASS_CELL_INPUT_CLASS, "text-center min-[1281px]:text-right");

          return (
            <Fragment key={`${exercise.exerciseId}-${modeSuffix}`}>
              <GlassExerciseLabel name={exerciseName} first={exerciseIndex === 0} style={revealStyle} />
              {exerciseIndex > 0 && (
                <div className="hidden sm:block"><GlassTableConnector /></div>
              )}
              <GlassTableCard
                id={exercise.exerciseId}
                style={revealStyle}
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
                      ) : (
                        <>
                          <td className={cn("px-2 py-3 font-sans text-sm tabular-nums text-ink sm:px-4", "text-center min-[1281px]:text-right")}>
                            {savedSet && <>{savedSet.weight} <span className="text-xs text-muted">kg</span></>}
                          </td>
                          <td className={cn("px-2 py-3 font-sans text-sm tabular-nums text-ink sm:px-4", "text-center min-[1281px]:text-right")}>
                            {savedSet ? (
                              <>{savedSet.repetitions} <span className="text-xs text-muted">reps</span></>
                            ) : (
                              <span className="block text-[11px] leading-4 text-muted">
                                <span className="block">Set {index + 1}</span>
                                <span className="block">Not logged</span>
                              </span>
                            )}
                          </td>
                          <td className={cn("px-2 py-3 font-sans text-sm tabular-nums text-ink sm:px-4", "text-center min-[1281px]:text-right")}>
                            {savedSet?.actualRIR != null && <>{savedSet.actualRIR} <span className="text-xs text-muted">RIR</span></>}
                          </td>
                        </>
                      )}
                    </GlassTableRow>
                  );
                })}
              </GlassTableCard>
            </Fragment>
          );
        })}
      </div>
      {(
        <aside className={cn("space-y-4 min-[1281px]:sticky min-[1281px]:top-6 min-[1281px]:pb-16", isEditing ? "hidden sm:block" : "sm:hidden")}>
          <div key="edit-completion" className={swapClass}>
            <WorkoutCompletionCard completedSets={liveCompletedSets} targetSets={setTarget} />
          </div>
          <div key="edit-breakdown" className={swapClass ? `${swapClass} content-swap-delay-1` : undefined}>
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

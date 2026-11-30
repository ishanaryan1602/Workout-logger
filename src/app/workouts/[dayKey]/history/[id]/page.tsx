"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { Dumbbell, Clock, Layers, ChartNoAxesColumn, ChevronRight, MoreHorizontal, Eye, Pencil, Plus, Trash2, X, ChevronLeft } from "lucide-react";
import { format } from "date-fns";
import { notFound, useRouter } from "next/navigation";
import { DetailLayout } from "@/components/detail-layout";
import { isCompletedSetEntry } from "@/features/workouts/schemas";
import { muscleSetBreakdown } from "@/features/workouts/data/muscles";
import { WORKOUT_TEMPLATE } from "@/features/workouts/data/template";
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
  const [sheet,setSheet]=useState<"actions"|"delete"|null>(null);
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

  const breakdown = isEditing
    ? muscleSetBreakdown(
        workout.exercises.map((exercise) => {
          return {
            id: exercise.exerciseId,
            sets: exercise.prescribedSets || exercise.sets.length,
            completedSets: countCompletedDraftSets(drafts[exercise.exerciseId]),
          };
        })
      )
    : [];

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

  async function saveEdits() {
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

  const elapsed=Math.round((Date.parse(workout.completedAt ?? "")-Date.parse(workout.startedAt))/60000);
  const volume=workout.exercises.reduce((n,e)=>n+e.sets.reduce((s,x)=>s+(x.completed?x.weight*x.repetitions:0),0),0);
  return <><div className="rd-workout-detail hidden"><div className="rd-detail-top"><Link href="/training?section=workout-history" aria-label="Back"><ChevronLeft/></Link><strong>Workout Details</strong><button aria-label="Workout actions" onClick={()=>setSheet("actions")}><MoreHorizontal/></button></div><div className="rd-detail-hero"><Dumbbell size={28}/><div><h1>{label}</h1><p>{format(workoutDate,"EEE, MMM d, yyyy")}</p></div></div><div className="rd-detail-stats">{[{Icon:Clock,v:elapsed>0&&elapsed<=360?elapsed+"m":"—",l:"Duration"},{Icon:Layers,v:workout.exercises.length,l:"Exercises"},{Icon:Dumbbell,v:completedSets,l:"Total Sets"},{Icon:ChartNoAxesColumn,v:volume.toLocaleString()+" kg",l:"Total Volume"}].map(({Icon,v,l})=><div className="rd-card" key={l}><Icon size={18}/><strong>{v}</strong><p>{l}</p></div>)}</div><div className="rd-heading"><h2>Exercises</h2><span>{workout.exercises.length} exercises · {completedSets} sets</span></div>{workout.exercises.map((e,i)=><details className="rd-card rd-exercise" key={e.exerciseId} open={i===0?true:undefined}><summary><span>{i+1}</span><div><strong>{e.exerciseName}</strong><p>{e.sets.filter(s=>s.completed).length} sets</p></div><ChevronRight size={18}/></summary><table><thead><tr>{["Set","Weight","Reps","RIR"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{e.sets.filter(s=>s.completed).map(s=><tr key={s.setNumber}><td>{s.setNumber}</td><td>{s.weight} kg</td><td>{s.repetitions}</td><td>{s.actualRIR??"—"}</td></tr>)}</tbody></table></details>)}<div className="rd-detail-actions"><button onClick={()=>setSheet(null)}><Eye/>View</button><button onClick={enterEditMode}><Pencil/>Edit</button><Link href={`/workouts/${route.dayKey}`}><Plus/>Log</Link><button onClick={()=>setSheet("delete")}><Trash2/>Delete</button></div><Dialog.Root open={sheet!==null||isEditing} onOpenChange={open=>{if(!open&&!saving){setSheet(null);setIsEditing(false);}}}><Dialog.Portal><Dialog.Overlay className="rd-detail-overlay"/><Dialog.Content className={`rd-detail-dialog ${sheet==="delete"?"rd-delete-dialog":isEditing?"rd-edit-dialog":"rd-actions-dialog"}`}><>{sheet==="delete"&&!isEditing&&<div className="rd-delete-icon"><Trash2 size={24}/></div>}</><Dialog.Title>{isEditing?"Edit Workout":sheet==="delete"?"Delete this workout?":"Workout Actions"}</Dialog.Title><Dialog.Description>{isEditing?"Modify logged sets, weight, reps and RIR.":sheet==="delete"?"This permanently removes the workout and its exercise data. This action cannot be undone.":"Choose an action for this workout."}</Dialog.Description>{isEditing?<><label>Date<input type="date" value={draftDate} onChange={e=>setDraftDate(e.target.value)}/></label>{workout.exercises.map(e=><details key={e.exerciseId} className="rd-card rd-exercise" open><summary>{e.exerciseName}<ChevronRight size={16}/></summary><table><thead><tr>{["Set","Weight","Reps","RIR"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{(drafts[e.exerciseId]??[]).map((s,i)=><tr key={i}><td>{i+1}</td>{(["weight","reps","rir"] as const).map(k=><td key={k}><input aria-label={`${e.exerciseName} set ${i+1} ${k}`} type="number" min="0" step={k==="weight"?"0.5":"1"} value={s[k]} onChange={ev=>updateDraftSet(e.exerciseId,i,{[k]:ev.target.value})}/></td>)}</tr>)}</tbody></table></details>)}<div className="rd-sheet-buttons"><button disabled={saving} onClick={()=>setIsEditing(false)}>Cancel</button><button disabled={saving} onClick={()=>void saveEdits()}>Save Changes</button></div></>:sheet==="delete"?<div className="rd-sheet-buttons"><button disabled={saving} onClick={()=>setSheet(null)}>Cancel</button><button disabled={saving} onClick={async()=>{setSaving(true);try{await deleteWorkout(workout.id);router.push("/training?section=workout-history");}catch{setStatusMessage("Could not delete workout.");setSaving(false);}}}>Delete</button></div>:<div className="rd-sheet-options"><button onClick={()=>setSheet(null)}><Eye/><span><strong>View Workout</strong><small>See full workout details</small></span><ChevronRight/></button><button onClick={()=>{setSheet(null);enterEditMode();}}><Pencil/><span><strong>Edit Workout</strong><small>Modify exercises, sets and reps</small></span><ChevronRight/></button><Link href={`/workouts/${route.dayKey}`}><Plus/><span><strong>Log Workout</strong><small>Use this workout as a template</small></span><ChevronRight/></Link><button onClick={()=>setSheet("delete")}><Trash2/><span><strong>Delete Workout</strong><small>Permanently remove this workout</small></span><ChevronRight/></button></div>}{statusMessage&&<p role="alert">{statusMessage}</p>}<Dialog.Close className="rd-sheet-close" aria-label="Close" disabled={saving}><X size={18}/></Dialog.Close></Dialog.Content></Dialog.Portal></Dialog.Root></div><div className="rd-original-workout-detail contents"><DetailLayout backHref="/training?section=workout-history" backLabel="Training" breadcrumbSection="Workout history" breadcrumbSectionHref="/training?section=workout-history" currentLabel={label} description={<span key={isEditing ? "edit-desc" : "view-desc"} className={`${swapClass} inline-block`}>{isEditing ? `Edit logged weight, reps, and effort (${liveCompletedSets} of ${setTarget} sets entered).` : `${completedSets} of ${setTarget} prescribed sets logged.`}</span>} breadcrumbTail={date} scrollable sidebar={<SessionSequence exercises={templateExercises} />}>
    <div className="grid min-h-0 flex-1 gap-6 min-[1281px]:grid-cols-[minmax(0,1fr)_22rem]">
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
      {isEditing && (
        <aside className="space-y-4 min-[1281px]:sticky min-[1281px]:top-6 min-[1281px]:pb-16">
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
  </DetailLayout></div></>;
}

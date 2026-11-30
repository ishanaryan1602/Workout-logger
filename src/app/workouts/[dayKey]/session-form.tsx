"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import type { ExerciseTemplate } from "@/features/workouts/data/template";
import Link from "next/link";
import { CalendarDays, X, Plus } from "lucide-react";
import { isCompletedSetEntry } from "@/features/workouts/schemas";
import { muscleSetBreakdown } from "@/features/workouts/data/muscles";
import { createWorkout, getWorkoutById, updateWorkout } from "@/features/workouts/repository";
import { notifyRouteNavigation, scrollPageToTop } from "@/lib/route-loader";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { DayKey } from "@/types";
import { CancelButton } from "@/components/ui";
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


  function selectExercise(id: string) {
    setActiveExerciseId(id);
    window.dispatchEvent(new CustomEvent("workout:select", { detail: id }));
  }

  function updateSet(exerciseId: string, index: number, patch: Partial<SetEntryState>) {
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
      sets: Array.from({ length: entries[exercise.id]?.length ?? exercise.sets }, (_, index) => {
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
      notes: String(form.get("notes") ?? ""),
      exercises: payloadExercises,
    };
    try {
      if (editId) {
        await updateWorkout(editId, payload);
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
      id: exercise.id,
      sets: exercise.sets,
      completedSets: countCompletedSets(entries[exercise.id]),
    }))
  );

  const workoutDate = selectedDate ? new Date(`${selectedDate}T12:00:00`) : new Date();

  const actions = (
    <>
      <CancelButton fallbackHref="/training?section=calendar" disabled={saving} />
      <button type="button" data-open-date-picker className="card-btn-secondary h-10 rounded-xl px-3 text-sm font-medium sm:hidden">
        {editId ? "Change date" : "Choose date"}
      </button>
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
    <form action={submit} className="flex min-h-0 w-full flex-1 flex-col justify-between pb-0">
      <input type="hidden" name="startedAt" value={selectedDate || format(new Date(), "yyyy-MM-dd")} />

      <div className="rd-log-sheet hidden"><div className="rd-detail-top"><h1>{editId?"Edit Workout":"Log Workout"}</h1><Link href="/training?section=workouts" aria-label="Close"><X/></Link></div><p>Add a workout entry with your sets and notes.</p><label>Date<input type="date" value={format(workoutDate,"yyyy-MM-dd")} onChange={e=>{if(e.target.value)router.replace(`/workouts/${dayKey}?date=${e.target.value}${editId?`&edit=${editId}`:""}`);}}/></label><h2>Exercises</h2>{exercises.map(e=><div className="rd-card rd-exercise" key={e.id}><strong>{e.name}</strong><table><thead><tr>{["Set","Weight","Reps","RIR"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{(entries[e.id]??[]).map((s,i)=><tr key={i}><td>{i+1}</td>{(["weight","reps","rir"] as const).map(k=><td key={k}><input aria-label={`${e.name} set ${i+1} ${k}`} type="number" min="0" step={k==="weight"?"0.5":"1"} value={s[k]} onChange={ev=>updateSet(e.id,i,{[k]:ev.target.value})}/></td>)}</tr>)}</tbody></table><button type="button" className="rd-add-set" onClick={()=>setEntries(prev=>({...prev,[e.id]:[...(prev[e.id]??[]),{weight:"",reps:"",rir:""}]}))}><Plus size={16}/> Add Set</button></div>)}<label>Notes (optional)<textarea name="notes" placeholder="Add any notes about the workout…"/></label><button className="card-btn rd-log-submit" disabled={saving} type="submit">{saving?"Saving…":editId?"Save Changes":"Log Workout"}</button>{message&&<p role="alert">{message}</p>}</div><div className="rd-original-log grid min-h-0 flex-1 gap-6 min-[1281px]:grid-cols-[minmax(0,1fr)_22rem]">
        <div ref={scrollRef} className="workout-exercise-scroll workout-page-exercises max-sm:-mx-[22px] -mt-4 min-h-0 overflow-auto max-sm:px-[22px] pt-4 sm:-mx-7 sm:-mt-5 sm:px-7 sm:pt-5" style={{ paddingBottom: bottomSpace }}>
          <GlassDatePill date={workoutDate} title="Workout actions" actions={actions} onDateSelect={(date) => {
            const params = new URLSearchParams({ date: format(date, "yyyy-MM-dd") });
            if (editId) params.set("edit", editId);
            router.replace(`/workouts/${dayKey}?${params.toString()}`);
          }} />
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
                  columns={4}
                  active={isActiveExercise}
                  onSelect={() => selectExercise(exercise.id)}
                  tableClassName="workout-set-table min-w-full min-[1281px]:min-w-[46rem]"
                  footer={
                    exercise.finisher ? (
                      <p className="border-t border-line/55 px-4 py-2.5 text-xs leading-5 text-caution">
                        {exercise.finisher}
                      </p>
                    ) : undefined
                  }
                >
                  {Array.from({ length: exercise.sets }, (_, index) => {
                    const row = sets[index] ?? { weight: "", reps: "", rir: "" };
                    const inputClass = cn(GLASS_CELL_INPUT_CLASS, "text-center min-[1281px]:text-right");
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
                        <td className="px-1 py-2.5 sm:px-2">
                          <label className="block">
                            <span className="sr-only">{exercise.name} set {index + 1} weight in kg</span>
                            <input
                              name={`${exercise.id}-weight-${index}`}
                              type="number"
                              min="0"
                              step="0.5"
                              inputMode="decimal"
                              placeholder="kg"
                              value={row.weight}
                              onChange={(event) => updateSet(exercise.id, index, { weight: event.target.value })}
                              className={inputClass}
                            />
                          </label>
                        </td>
                        <td className="px-1 py-2.5 sm:px-2">
                          <label className="block">
                            <span className="sr-only">{exercise.name} set {index + 1} repetitions</span>
                            <input
                              name={`${exercise.id}-reps-${index}`}
                              type="number"
                              min="0"
                              placeholder="reps"
                              value={row.reps}
                              onChange={(event) => updateSet(exercise.id, index, { reps: event.target.value })}
                              className={inputClass}
                            />
                          </label>
                        </td>
                        <td className="px-1 py-2.5 sm:px-2">
                          <label className="block">
                            <span className="sr-only">{exercise.name} set {index + 1} reps in reserve</span>
                            <input
                              name={`${exercise.id}-rir-${index}`}
                              type="number"
                              min="0"
                              max="5"
                              placeholder="RIR"
                              value={row.rir}
                              onChange={(event) => updateSet(exercise.id, index, { rir: event.target.value })}
                              className={inputClass}
                            />
                          </label>
                        </td>
                      </GlassTableRow>
                    );
                  })}
                </GlassTableCard>
              </Fragment>
            );
          })}
        </div>
        <aside className="space-y-4 min-[1281px]:sticky min-[1281px]:top-6 min-[1281px]:pb-16">
          <WorkoutCompletionCard completedSets={completedSets} targetSets={totalSets} />
          <MuscleSetBreakdownCard items={breakdown} />
        </aside>
      </div>

      <div className={cn("rd-original-log workout-action-bar mt-5 shrink-0", !message && "max-sm:hidden")}>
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

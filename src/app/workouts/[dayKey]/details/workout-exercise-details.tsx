"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import type { ProgramExercise as ExerciseTemplate } from "@/features/workouts/data/program-repository";
import { ExerciseScroll } from "./exercise-scroll";

export function WorkoutExerciseDetails({ exercises, purposes, targets }: { exercises: ExerciseTemplate[]; purposes: Record<string, string>; targets: Record<string, string[]> }) {
  const [selectedId, setSelectedId] = useState<string | null>(exercises[0]?.id ?? null);
  const selectedExercise = exercises.find((exercise) => exercise.id === selectedId) ?? exercises[0];
  const selectedPurpose = selectedExercise ? purposes[selectedExercise.id] ?? "Included to provide balanced, progressive training for this session." : "";

  useEffect(() => {
    const syncSelection = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (exercises.some((exercise) => exercise.id === id)) setSelectedId(id);
    };
    window.addEventListener("workout:select", syncSelection);
    return () => window.removeEventListener("workout:select", syncSelection);
  }, [exercises]);

  return <div className="mobile-workout-detail-content flex min-h-0 flex-1 flex-col justify-start sm:justify-center">
    {selectedExercise && (
      <div role="group" aria-label="Exercises" className="mobile-workout-exercise-list flex flex-col gap-1.5 sm:hidden">
        {exercises.map((exercise, index) => {
          const isActive = exercise.id === selectedExercise.id;
          return (
            <div key={exercise.id} style={{ animationDelay: `${index * 70}ms` }} className={`mobile-workout-exercise-card ${isActive ? "is-expanded" : ""}`}>
              <button
                type="button"
                data-no-press
                aria-expanded={isActive}
                onClick={() => {
                  setSelectedId(exercise.id);
                  window.dispatchEvent(new CustomEvent("workout:select", { detail: exercise.id }));
                }}
                className="mobile-workout-exercise-row"
              >
                <span className="flex min-w-0 flex-1 items-baseline gap-x-2 text-left">
                  <span className="truncate">{exercise.name}</span>
                  <span className="shrink-0 text-xs text-muted">· {exercise.sets} {exercise.sets === 1 ? "set" : "sets"}</span>
                </span>
                <Plus className="mobile-workout-exercise-toggle" size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
              <div className={`mobile-workout-exercise-description grid overflow-hidden transition-[grid-template-rows,opacity] duration-[650ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${isActive ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                <div className="min-h-0 overflow-hidden px-[14px]">
                  <p className={`pb-[14px] transition-transform duration-[650ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${isActive ? "translate-y-0" : "-translate-y-1.5"}`}>{purposes[exercise.id] ?? "Included to provide balanced, progressive training for this session."}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    )}
    <ExerciseScroll>
      {selectedExercise && <section id={selectedExercise.id} className="workout-exercise-item workout-selected overflow-hidden rounded-xl">
        <div className="flex flex-col items-center gap-2 py-3 text-center"><div className="hidden w-full min-w-0 max-w-3xl sm:block"><p className="workout-description-copy text-xs leading-5 text-muted min-[1281px]:text-sm min-[1281px]:leading-6">{selectedPurpose}</p><div className="workout-target-pills mt-2 hidden flex-wrap justify-center gap-1.5 sm:flex">{(targets[selectedExercise.id] ?? ["Full body"]).map((target) => <span key={target} className="frost-pill rounded-full px-2 py-1 text-[10px] text-muted">{target}</span>)}</div></div>{selectedExercise.finisher && <span className="shrink-0 rounded-md bg-caution/10 px-2 py-1 text-[10px] text-caution">Finisher</span>}</div>
        {selectedExercise.finisher && <p className="pb-3 text-center text-xs leading-5 text-caution">{selectedExercise.finisher}</p>}
      </section>}
    </ExerciseScroll>
  </div>;
}

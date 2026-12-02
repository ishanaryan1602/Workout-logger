"use client";

import { useEffect, useState } from "react";
import type { ProgramExercise as ExerciseTemplate } from "@/features/workouts/data/program-repository";
import { WorkoutBodyMap } from "@/features/workouts/body-map";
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

  return <div className="flex min-h-0 flex-1 flex-col justify-center">
    {selectedExercise && (
      <div role="group" aria-label="Exercises" className="mb-[65px] flex flex-wrap justify-center gap-2 text-center sm:hidden">
        {exercises.map((exercise) => {
          const isActive = exercise.id === selectedExercise.id;
          return (
            <button
              type="button"
              key={exercise.id}
              aria-pressed={isActive}
              onClick={() => {
                setSelectedId(exercise.id);
                window.dispatchEvent(new CustomEvent("workout:select", { detail: exercise.id }));
              }}
              className={"frost-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-200 " + (isActive
                ? "border-purple/60 text-ink"
                : "text-muted hover:border-purple/40 hover:text-ink")}
            >
              <span>{exercise.name}</span>
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-muted">
                <span aria-hidden="true">·</span>
                <span>{exercise.sets} {exercise.sets === 1 ? "set" : "sets"}</span>
              </span>
            </button>
          );
        })}
      </div>
    )}
    <div className="workout-details-body-map mb-5"><WorkoutBodyMap exercises={selectedExercise ? [selectedExercise] : []} width={220} /></div>
    <ExerciseScroll>
      {selectedExercise && <section id={selectedExercise.id} key={selectedExercise.id} className="workout-exercise-item workout-selected overflow-hidden rounded-xl">
        <div className="flex flex-col items-center gap-2 py-3 text-center"><div className="hidden w-full min-w-0 max-w-3xl sm:block"><p className="workout-description-copy text-xs leading-5 text-muted min-[1281px]:text-sm min-[1281px]:leading-6">{selectedPurpose}</p><div className="workout-target-pills mt-2 hidden flex-wrap justify-center gap-1.5 sm:flex">{(targets[selectedExercise.id] ?? ["Full body"]).map((target) => <span key={target} className="frost-pill rounded-full px-2 py-1 text-[10px] text-muted">{target}</span>)}</div></div>{selectedExercise.finisher && <span className="shrink-0 rounded-md bg-caution/10 px-2 py-1 text-[10px] text-caution">Finisher</span>}</div>
        {selectedExercise.finisher && <p className="pb-3 text-center text-xs leading-5 text-caution">{selectedExercise.finisher}</p>}
      </section>}
    </ExerciseScroll>
  </div>;
}

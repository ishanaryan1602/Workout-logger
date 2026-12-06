"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import type { ExerciseCatalogRow } from "@/features/exercises/schemas";
import type { ProgramExercise as ExerciseTemplate } from "@/features/workouts/data/program-repository";
import { Accordion } from "@/components/accordion";
import { BarListCard } from "@/components/workout-aside-cards";
import { revealOpeningItem } from "@/lib/accordion-reveal";
import { ExerciseScroll } from "./exercise-scroll";

const PILL_CLASS = "frost-pill muscle-target-pill rounded-full px-2 py-1 text-[10px] capitalize text-muted";

function formatMuscleLabel(muscle: string): string {
  return muscle.replace(/_/g, " ");
}

function ExerciseStructuredDetails({
  entry,
  description,
  fallbackTargets,
  centered = false,
}: {
  entry?: ExerciseCatalogRow;
  description: string;
  fallbackTargets: string[];
  centered?: boolean;
}) {
  const primary = entry && entry.primary_muscles.length > 0 ? entry.primary_muscles : fallbackTargets;
  const secondary = entry?.secondary_muscles ?? [];
  const muscles = Array.from(new Set([...primary, ...secondary]));

  return (
    <div className={centered ? "space-y-2.5 text-center" : "space-y-3.5 text-left"}>
      <p className="workout-description-copy text-xs leading-5 text-muted min-[1281px]:text-sm min-[1281px]:leading-6">
        {description}
      </p>

      <div className={`flex flex-wrap gap-1.5 ${centered ? "justify-center" : ""}`}>
        {muscles.map((muscle) => (
          <span key={muscle} className={PILL_CLASS}>
            {formatMuscleLabel(muscle)}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Sets per body part for the day, from each exercise's database catalog entry (exercises.body_part).
 * Exercises without a catalog entry or body part are skipped.
 */
function muscleSetTotals(exercises: ExerciseTemplate[]) {
  // Catalog rows can spell the same body part differently ("Upper Arms" / "upper_arms" / trailing space), so group on a normalised key.
  const totals = new Map<string, { muscle: string; sets: number }>();
  for (const exercise of exercises) {
    const bodyPart = exercise.catalog?.body_part?.trim();
    if (!bodyPart) continue;
    const key = bodyPart.toLowerCase().replace(/[_\s]+/g, " ");
    const entry = totals.get(key) ?? { muscle: bodyPart, sets: 0 };
    entry.sets += exercise.sets;
    totals.set(key, entry);
  }
  return Array.from(totals.values())
    .sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle));
}

function MuscleSetsCard({ exercises }: { exercises: ExerciseTemplate[] }) {
  const rows = muscleSetTotals(exercises);
  if (rows.length === 0) return null;
  const totalSets = exercises.reduce((total, exercise) => total + exercise.sets, 0);
  const maxSets = Math.max(...rows.map((row) => row.sets), 1);

  return (
    <BarListCard
      title="Sets by body part"
      meta={`${totalSets} ${totalSets === 1 ? "set" : "sets"}`}
      className="mb-4 shrink-0 sm:hidden"
      rows={rows.map(({ muscle, sets }) => ({
        key: muscle,
        label: formatMuscleLabel(muscle),
        value: String(sets),
        percent: (sets / maxSets) * 100,
        description: `${formatMuscleLabel(muscle)}: ${sets} ${sets === 1 ? "set" : "sets"}`,
      }))}
    />
  );
}


export function WorkoutExerciseDetails({
  exercises,
  purposes,
  targets,
}: {
  exercises: ExerciseTemplate[];
  purposes: Record<string, string>;
  targets: Record<string, string[]>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(exercises[0]?.id ?? null);
  // Mobile accordion: everything starts closed; tapping an open item closes it.
  const [openId, setOpenId] = useState<string | null>(exercises.length === 1 ? exercises[0].id : null);

  const selectedExercise = exercises.find((exercise) => exercise.id === selectedId) ?? exercises[0];
  const selectedCatalog = selectedExercise?.catalog;
  const selectedDescription =
    selectedCatalog?.description ??
    (selectedExercise
      ? purposes[selectedExercise.id] ?? "Included to provide balanced, progressive training for this session."
      : "");

  useEffect(() => {
    const syncSelection = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (exercises.some((exercise) => exercise.id === id)) {
        setSelectedId(id);
        setOpenId(id);
      }
    };
    window.addEventListener("workout:select", syncSelection);
    return () => window.removeEventListener("workout:select", syncSelection);
  }, [exercises]);

  return <div className="mobile-workout-detail-content flex min-h-0 flex-1 flex-col justify-start sm:justify-center">
    <MuscleSetsCard exercises={exercises} />
    {selectedExercise && (
      <div role="group" aria-label="Exercises" className="mobile-workout-exercise-list flex flex-col gap-1.5 sm:hidden">
        {exercises.map((exercise, index) => {
          const isActive = exercise.id === openId;
          const entry = exercise.catalog;
          const displayName = entry?.name ?? exercise.name;
          const description =
            entry?.description ??
            purposes[exercise.id] ??
            "Included to provide balanced, progressive training for this session.";

          return (
            <div key={exercise.id} data-exercise-card={exercise.id} style={{ animationDelay: `${index * 70}ms` }} className={`mobile-workout-exercise-card ${isActive ? "is-expanded" : ""}`}>
              <Accordion
                open={isActive}
                onToggle={() => {
                  if (isActive) {
                    setOpenId(null);
                    return;
                  }
                  setOpenId(exercise.id);
                  revealOpeningItem(
                    () => document.querySelector<HTMLElement>(`[data-exercise-card="${CSS.escape(exercise.id)}"]`),
                    ".mobile-workout-exercise-description",
                  );
                  setSelectedId(exercise.id);
                  window.dispatchEvent(new CustomEvent("workout:select", { detail: exercise.id }));
                }}
                triggerClassName="mobile-workout-exercise-row"
                panelClassName="mobile-workout-exercise-description"
                header={
                  <>
                <span className="flex min-w-0 flex-1 items-baseline gap-x-2 text-left">
                  <span className="truncate">{displayName}</span>
                  <span className="shrink-0 text-xs text-muted">· {exercise.sets} {exercise.sets === 1 ? "set" : "sets"}</span>
                </span>
                <Plus className="mobile-workout-exercise-toggle" size={18} strokeWidth={1.8} aria-hidden="true" />
                  </>
                }
              >
                <div className="px-[14px]">
                  <div className={`pb-[14px] transition-transform duration-[650ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${isActive ? "translate-y-0" : "-translate-y-1.5"}`}>
                    <ExerciseStructuredDetails
                      entry={entry}
                      description={description}
                      fallbackTargets={targets[exercise.id] ?? ["Full body"]}
                    />
                  </div>
                </div>
              </Accordion>
            </div>
          );
        })}
      </div>
    )}
    <ExerciseScroll>
      {selectedExercise && <section id={selectedExercise.id} className="workout-exercise-item workout-selected overflow-hidden rounded-xl">
        <div className="flex flex-col items-center gap-2 py-3 text-center">
          <div className="hidden w-full min-w-0 max-w-3xl space-y-2.5 sm:block">
            <h2 className="text-base font-medium tracking-tight text-ink">{selectedCatalog?.name ?? selectedExercise.name}</h2>
            <ExerciseStructuredDetails
              entry={selectedCatalog}
              description={selectedDescription}
              fallbackTargets={targets[selectedExercise.id] ?? ["Full body"]}
              centered
            />
          </div>
          {selectedExercise.finisher && <span className="shrink-0 rounded-md bg-caution/10 px-2 py-1 text-[10px] text-caution">Finisher</span>}
        </div>
        {selectedExercise.finisher && <p className="pb-3 text-center text-xs leading-5 text-caution">{selectedExercise.finisher}</p>}
      </section>}
    </ExerciseScroll>
  </div>;
}

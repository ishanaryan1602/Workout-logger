"use client";

import Link from "next/link";
import { use } from "react";
import { notFound } from "next/navigation";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { DetailLayout } from "@/components/detail-layout";
import { NoProgram } from "@/components/no-program";
import { SessionSequence } from "../session-sequence";
import { WorkoutExerciseDetails } from "./workout-exercise-details";

export default function WorkoutDetails({ params }: { params: Promise<{ dayKey: string }> }) {
  const { dayKey } = use(params);
  const { current, loading } = useWorkoutProgram();
  const day = current(new Date())?.days[dayKey];
  if (loading) return <div data-route-loading="true" className="min-h-[40vh]" aria-label="Loading workout plan" />;
  if (!current(new Date())) return <NoProgram />;
  if (!day) return notFound();

  const totalSets = day.exercises.reduce((total, exercise) => total + exercise.sets, 0);

  return <DetailLayout hideStatus backHref="/training?section=workouts" backLabel="Training" breadcrumbSection="Workouts" breadcrumbSectionHref="/training?section=workouts" currentLabel={day.label} showMobileTitle description={`${day.exercises.length} exercises · ${totalSets} sets`} scrollable sidebar={<SessionSequence exercises={day.exercises} />}>
    <WorkoutExerciseDetails exercises={day.exercises} />
    <div className="workout-action-bar hidden justify-center sm:flex min-[1281px]:justify-end">
      <Link href={`/workouts/${dayKey}`} className="card-btn hidden h-10 items-center justify-center rounded-xl px-5 text-sm font-medium sm:inline-flex">
        Log this session
      </Link>
    </div>
  </DetailLayout>;
}

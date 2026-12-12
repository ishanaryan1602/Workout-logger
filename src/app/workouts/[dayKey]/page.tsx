"use client";

import { use } from "react";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { SessionForm } from "./session-form";
import { SessionSequence } from "./session-sequence";
import { DetailLayout } from "@/components/detail-layout";
import { NoProgram } from "@/components/no-program";

export default function WorkoutDetail({ params, searchParams }: { params: Promise<{ dayKey: string }>; searchParams: Promise<{ date?: string; edit?: string }> }) {
  const { dayKey } = use(params);
  const { date, edit } = use(searchParams);
  const workoutDate = date ? new Date(`${date}T12:00:00`) : new Date();
  const { current, loading } = useWorkoutProgram();
  const day = current(workoutDate)?.days[dayKey];
  if (loading) return <div data-route-loading="true" className="min-h-[40vh]" aria-label="Loading workout plan" />;
  if (!current(workoutDate)) return <NoProgram />;
  if (!day) return notFound();

  const totalSets = day.exercises.reduce((total, exercise) => total + exercise.sets, 0);
  return <DetailLayout backHref="/training" backLabel="Training" breadcrumbSection="Workouts" breadcrumbSectionHref="/training?section=workouts" currentLabel={day.label} description={`Log load, repetitions, and effort across ${day.exercises.length} exercises (${totalSets} prescribed sets).`} breadcrumbTail={format(workoutDate, "d MMM yyyy")} scrollable sidebar={<SessionSequence exercises={day.exercises} />}><SessionForm dayKey={dayKey} exercises={day.exercises} selectedDate={date} editId={edit} /></DetailLayout>;
}

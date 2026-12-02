import { notFound } from "next/navigation";
import { format } from "date-fns";
import { getWorkoutTemplateForDate } from "@/features/workouts/data/template";
import { SessionForm } from "./session-form";
import { SessionSequence } from "./session-sequence";
import { DetailLayout } from "@/components/detail-layout";

export default async function WorkoutDetail({ params, searchParams }: { params: Promise<{ dayKey: string }>; searchParams: Promise<{ date?: string; edit?: string }> }) {
  const { dayKey } = await params;
  const { date, edit } = await searchParams;
  const workoutDate = date ? new Date(`${date}T12:00:00`) : new Date();
  const day = getWorkoutTemplateForDate(workoutDate)[dayKey as keyof ReturnType<typeof getWorkoutTemplateForDate>];
  if (!day) notFound();

  const totalSets = day.exercises.reduce((total, exercise) => total + exercise.sets, 0);
  return <DetailLayout backHref="/training" backLabel="Training" breadcrumbSection="Workouts" breadcrumbSectionHref="/training?section=workouts" currentLabel={day.label} description={`Log load, repetitions, and effort across ${day.exercises.length} exercises (${totalSets} prescribed sets).`} breadcrumbTail={format(workoutDate, "d MMM yyyy")} scrollable sidebar={<SessionSequence exercises={day.exercises} />}><SessionForm dayKey={dayKey} exercises={day.exercises} selectedDate={date} editId={edit} /></DetailLayout>;
}

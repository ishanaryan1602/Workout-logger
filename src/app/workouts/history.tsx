"use client";

import { useCallback } from "react";
import { HistoryTimeline } from "@/components/history-timeline";

type Session = {
  _id: string;
  dayKey: string;
  startedAt: string;
  exercises: { sets: { weight: number; repetitions: number }[] }[];
};

export function WorkoutHistory() {
  const getDate = useCallback((item: Session) => item.startedAt, []);
  const getSummary = useCallback(
    (item: Session) =>
      `${item.dayKey.replace("-", " ")} · ${item.exercises.length} exercises · ${item.exercises.reduce((total, exercise) => total + exercise.sets.length, 0)} sets`,
    []
  );
  const getAction = useCallback(
    (item: Session) => ({
      label: "View",
      href: `/workouts/${item.dayKey}/history/${item._id}`,
    }),
    []
  );

  return (
    <HistoryTimeline<Session>
      title="Workout history"
      ctaLabel="Log workout"
      ctaHref="/workouts/push-a"
      emptyMessage="No workouts logged yet. Completed sessions will appear here."
      apiPath="/api/workouts"
      deleteConfirmMessage="Delete this workout?"
      monthNavAriaLabel="Workout history months"
      getDate={getDate}
      getSummary={getSummary}
      getAction={getAction}
    />
  );
}

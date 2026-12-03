"use client";

import { useCallback, useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { liveQuery } from "dexie";
import { useAuth } from "@/components/auth-provider";
import { HistoryTimeline } from "@/components/history-timeline";
import { deleteWorkout, listWorkouts } from "@/features/workouts/repository";
import { getLocalDatabase } from "@/lib/local-db";
import type { WorkoutSessionRecord } from "@/types";

export function WorkoutHistory({ onViewCalendar }: { onViewCalendar: () => void }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [pending, setPending] = useState<{ userId: string; ids: Set<string> }>();

  useEffect(() => {
    const db = getLocalDatabase();
    if (!userId || !db) return;

    const subscription = liveQuery(async () => {
      const mutations = await db.pendingMutations.where("userId").equals(userId)
        .filter(({ kind }) => kind === "workout.create" || kind === "workout.update")
        .toArray();
      return new Set(mutations.map(({ entityId }) => entityId));
    }).subscribe({
      next: (ids) => setPending({ userId, ids }),
      error: () => setPending(undefined),
    });

    return () => subscription.unsubscribe();
  }, [userId]);

  const getDate = useCallback((item: WorkoutSessionRecord) => item.startedAt, []);
  const getSummary = useCallback(
    (item: WorkoutSessionRecord) =>
      `${item.dayKey.replace("-", " ")} · ${item.exercises.length} exercises · ${item.exercises.reduce((total, exercise) => total + exercise.sets.filter((set) => set.completed).length, 0)} sets`,
    []
  );
  const getMobileTitle = useCallback(
    (item: WorkoutSessionRecord) =>
      item.dayKey
        .split("-")
        .map((part, idx) => (idx === 0 ? part.charAt(0).toUpperCase() + part.slice(1) : part.toUpperCase()))
        .join(" "),
    []
  );
  const getMobileCollapsedMeta = useCallback(
    (item: WorkoutSessionRecord) => format(parseISO(item.startedAt), "d MMMM"),
    []
  );
  const getMobileMeta = useCallback(
    (item: WorkoutSessionRecord) =>
      `${item.exercises.length} exercises · ${item.exercises.reduce((total, exercise) => total + exercise.sets.filter((set) => set.completed).length, 0)} sets`,
    []
  );
  const getMobileDescription = useCallback(
    (item: WorkoutSessionRecord) => format(parseISO(item.startedAt), "EEEE, d MMMM yyyy"),
    []
  );
  const getAction = useCallback(
    (item: WorkoutSessionRecord) => ({
      label: "View",
      href: `/workouts/${item.dayKey}/history/${item.id}`,
    }),
    []
  );

  return (
    <HistoryTimeline<WorkoutSessionRecord>
      title="Workout history"
      onViewCalendar={onViewCalendar}
      ctaLabel="Log session"
      ctaHref="/workouts/push-a"
      emptyTitle="No workouts yet"
      emptyMessage="Log your first workout to start building your training history."
      emptyDesktopMessage="No workouts logged yet. Completed sessions will appear here."
      loadItems={listWorkouts}
      minimumLoadingMs={0}
      deleteItem={deleteWorkout}
      deleteConfirmMessage="Delete this workout?"
      monthNavAriaLabel="Workout history months"
      isItemPending={(item) => pending?.userId === userId && pending?.ids.has(item.id) === true}
      getDate={getDate}
      getSummary={getSummary}
      getMobileTitle={getMobileTitle}
      getMobileCollapsedMeta={getMobileCollapsedMeta}
      getMobileMeta={getMobileMeta}
      getMobileDescription={getMobileDescription}
      getAction={getAction}
      getMobileEditHref={(item) => `/workouts/${item.dayKey}/history/${item.id}?edit=1`}
    />
  );
}

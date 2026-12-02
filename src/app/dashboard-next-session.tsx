"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PageDescription, PageHeading } from "@/components/ui";
import { getWorkoutTemplateForDate, nextWorkoutKey } from "@/features/workouts/data/template";
import { listWorkouts } from "@/features/workouts/repository";
import type { WorkoutSessionRecord } from "@/types";

export function DashboardNextSession() {
  const [workouts, setWorkouts] = useState<WorkoutSessionRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    listWorkouts()
      .then(setWorkouts)
      .catch(() => setWorkouts([]))
      .finally(() => setLoaded(true));
  }, []);

  const dayKey = useMemo(() => nextWorkoutKey(workouts), [workouts]);
  const day = getWorkoutTemplateForDate(new Date())[dayKey];
  const setTotal = day.exercises.reduce((total, exercise) => total + exercise.sets, 0);

  return (
    <div className="hero-copy-stagger">
      <p className="min-h-5 text-sm text-muted">Your next session</p>
      <PageHeading className="mt-3">
        {loaded ? (
          day.label
        ) : (
          <span data-mobile-route-loading="true" className="hidden sm:inline">
            Loading…
          </span>
        )}
      </PageHeading>
      <PageDescription className="mt-5 max-w-md">
        {day
          ? `${setTotal} working sets built around controlled reps, consistent effort, and steady progress.`
          : "Checking your training rotation…"}
      </PageDescription>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Link
          href={`/workouts/${dayKey}`}
          className="inline-flex rounded-xl bg-purple px-4 py-2.5 text-sm font-medium text-white transition hover:brightness-110"
        >
          Start workout
        </Link>
        <Link
          href="/training"
          className="text-sm font-medium text-muted transition hover:text-ink"
        >
          View training →
        </Link>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { StatCard } from "@/components/ui";
import { listMeasurements } from "@/features/measurements/repository";
import { listWorkouts } from "@/features/workouts/repository";

type Stats = {
  workouts: number;
  latestMeasurement?: { bodyWeightKg?: number; measuredAt: string } | null;
};

export function DashboardStats() {
  const [stats, setStats] = useState<Stats>({ workouts: 0 });

  useEffect(() => {
    Promise.all([listWorkouts(), listMeasurements()])
      .then(([workouts, measurements]) => {
        const completed = workouts.filter((item) => item.status === "completed").length;
        setStats({
          workouts: completed,
          latestMeasurement: measurements[0] ?? null,
        });
      })
      .catch(() => undefined);
  }, []);

  return (
    <>
      <StatCard
        label="Latest body weight"
        iconTone="positive"
        icon={
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-4 w-4"
          >
            <path
              strokeLinecap="round"
              d="M12 3v18M7 7c0-2 2-3 5-3s5 1 5 3-2 3-5 3-5 1-5 3 2 3 5 3 5-1 5-3"
            />
          </svg>
        }
        value={
          stats.latestMeasurement?.bodyWeightKg
            ? `${stats.latestMeasurement.bodyWeightKg} kg`
            : "No data yet"
        }
        meta={
          stats.latestMeasurement
            ? new Date(stats.latestMeasurement.measuredAt).toLocaleDateString("en-IN")
            : "Add your first check-in"
        }
      />
      <StatCard
        label="Completed workouts"
        iconTone="purple"
        icon={
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-4 w-4"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="m5 12 4 4L19 6" />
          </svg>
        }
        value={stats.workouts}
        meta="Synced sessions in this block"
      />
    </>
  );
}

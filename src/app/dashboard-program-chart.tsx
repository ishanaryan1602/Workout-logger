"use client";

import { useEffect, useMemo, useState } from "react";
import { listWorkouts } from "@/features/workouts/repository";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import type { WorkoutSessionRecord } from "@/types";

function localDateKey(value: string | Date) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function DashboardProgramChart() {
  const [workouts, setWorkouts] = useState<WorkoutSessionRecord[]>([]);
  const { programs, loading: planLoading } = useWorkoutProgram();

  useEffect(() => {
    listWorkouts().then(setWorkouts).catch(() => setWorkouts([]));
  }, []);

  const progress = useMemo(() => {
    const sorted = [...workouts].sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
    const today = localDateKey(new Date());
    const todayWorkout = sorted.find((workout) => localDateKey(workout.startedAt) === today);
    const focusKey = todayWorkout?.dayKey ?? sorted[0]?.dayKey ?? "push-a";
    const focusVersion = todayWorkout?.templateVersion ?? sorted[0]?.templateVersion ?? 2;
    const labels = Object.fromEntries(
      Object.entries(programs.find((program) => program.version === focusVersion)?.days ?? {}).map(([key, value]) => [key, value.label])
    );
    const allSessions = sorted.filter((workout) => workout.dayKey === focusKey).reverse();
    const sessions = allSessions.slice(-16);
    const strengthScores = allSessions
      .map((session) => {
        const sets = session.exercises
          .flatMap((exercise) => exercise.sets)
          .filter((set) => Number(set.weight) > 0 && Number(set.repetitions) > 0);
        return sets.length
          ? sets.reduce((total, set) => total + Number(set.weight) * Number(set.repetitions), 0) /
          sets.length
          : 0;
      })
      .filter((score) => score > 0);
    const midpoint = Math.max(1, Math.floor(strengthScores.length / 2));
    const average = (values: number[]) =>
      values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0;
    const baseline = average(strengthScores.slice(0, midpoint));
    const recent = average(strengthScores.slice(midpoint));
    const change = baseline && recent ? Math.round(((recent - baseline) / baseline) * 100) : 0;
    const sessionScores = sessions.map((session) => {
      const sets = session.exercises
        .flatMap((exercise) => exercise.sets)
        .filter((set) => Number(set.weight) > 0 && Number(set.repetitions) > 0);
      return sets.length
        ? sets.reduce((total, set) => total + Number(set.weight) * Number(set.repetitions), 0) /
        sets.length
        : 0;
    });
    const maxScore = Math.max(...sessionScores, 0);
    return {
      focusKey,
      labels,
      sessions,
      change,
      trend:
        !baseline || strengthScores.length < 2
          ? "Need more data"
          : change > 3
            ? "Increasing"
            : change < -3
              ? "Decreasing"
              : "Stable",
      bars: Array.from({ length: 16 }, (_, index) => {
        const score = sessionScores[index];
        return score ? Math.max(12, Math.round((score / maxScore) * 100)) : 0;
      }),
    };
  }, [programs, workouts]);

  if (planLoading) return null;

  return (
    <div className="relative min-h-44 rounded-2xl bg-transparent p-5">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{progress.labels[progress.focusKey] ?? progress.focusKey} progress</span>
        <span>{progress.sessions.length} logged</span>
      </div>
      <div className="mt-7 flex h-24 items-end gap-1.5">
        {progress.bars.map((value, index) => (
          <span
            key={index}
            title={value ? `${progress.labels[progress.focusKey]} · ${value}% complete` : "Not logged"}
            className={`flex-1 rounded-t-md transition-colors ${value ? "bg-purple" : "bg-purple/10"}`}
            style={{
              height: `${Math.max(8, value)}%`,
              opacity: value ? Math.max(0.42, 0.95 - index * 0.025) : 0.7,
            }}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 text-[10px] uppercase tracking-[.16em] text-muted">
        <span>Start</span>
        <span>
          {progress.trend}
          {progress.change ? ` · ${progress.change > 0 ? "+" : ""}${progress.change}%` : ""}
        </span>
        <span>Week 16</span>
      </div>
    </div>
  );
}

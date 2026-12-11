"use client";

import Link from "next/link";
import type { Route } from "next";
import { format } from "date-fns";
import { ArrowUpRight, Dumbbell, Plus } from "lucide-react";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { distinctProgramDays } from "@/features/workouts/data/program-repository";
import { NoProgram } from "@/components/no-program";
import { notifyRouteNavigation } from "@/lib/route-loader";

export function WorkoutList({ logMode = false }: { logMode?: boolean }) {
  const todayKey = format(new Date(), "yyyy-MM-dd");
  const { current, loading } = useWorkoutProgram();
  const program = current(new Date());

  if (!loading && !program) return <NoProgram />;
  if (loading || !program) return <div data-route-loading="true" className="min-h-[40vh]" aria-label="Loading workout plan" />;
  return <div className="workout-list-stagger grid gap-4 md:grid-cols-2 min-[1281px]:grid-cols-3">
    {distinctProgramDays(program).map((day, index) => {
      const key = day.dayKey;
      const href = (logMode ? `/workouts/${key}?date=${todayKey}` : `/workouts/${key}/details`) as Route;
      return <Link href={href} onClick={notifyRouteNavigation} key={key} style={{ animationDelay: `${index * 70}ms` }} className="flat-card frost-card group relative flex min-h-48 flex-col justify-between overflow-hidden rounded-[1.5rem] p-6 transition duration-300 ease-out hover:border-purple/50">
        <div className="relative">
          <div className="flex items-center justify-between gap-3 text-xs text-muted">
            <span className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple/10 text-purple"><Dumbbell className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /></span>Workout {String(index + 1).padStart(2, "0")}</span>
            {logMode ? (
              <span className="frost-pill inline-flex h-8 w-8 items-center justify-center rounded-full text-ink transition group-hover:border-purple/50 group-hover:text-purple" aria-hidden="true">
                <Plus className="h-4 w-4" strokeWidth={2} />
              </span>
            ) : (
              <ArrowUpRight className="h-4 w-4 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-purple" aria-hidden="true" />
            )}
          </div>
          <h2 className="mt-4 text-xl font-medium tracking-tight text-ink">{day.label}</h2>
          <p className="mt-0.5 text-sm leading-6 text-muted">{day.exercises.length} exercises for a focused {day.label.toLowerCase()} session.</p>
        </div>
        <div className="relative mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3"><div className="min-w-0"><div className="flex min-w-0 flex-wrap items-center gap-1.5">{day.exercises.slice(0, 3).map((exercise) => <span key={exercise.id} title={exercise.name} className="frost-pill muscle-target-pill w-fit max-w-[6.75rem] shrink truncate rounded-full px-2 py-1 text-[11px] text-muted min-[420px]:max-w-[8rem] md:max-w-[7.25rem] min-[1281px]:max-w-[9rem]">{exercise.name}</span>)}{day.exercises.length > 3 && <span className="frost-pill muscle-target-pill w-fit shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-[11px] text-muted">+{day.exercises.length - 3} more</span>}</div></div><span className="shrink-0 whitespace-nowrap text-xs font-medium text-muted">{day.exercises.reduce((total, exercise) => total + exercise.sets, 0)} sets</span></div>
      </Link>;
    })}
  </div>;
}

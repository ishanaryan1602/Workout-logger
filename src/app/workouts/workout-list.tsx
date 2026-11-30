"use client";

import { useEffect, useState } from "react";
import { listWorkouts } from "@/features/workouts/repository";
import type { WorkoutSessionRecord } from "@/types";
import Link from "next/link";
import type { Route } from "next";
import { format } from "date-fns";
import { ArrowUpRight, ChevronRight, Dumbbell, Plus } from "lucide-react";
import { WORKOUT_TEMPLATE, prescribedSetTotal } from "@/features/workouts/data/template";
import { notifyRouteNavigation } from "@/lib/route-loader";

const workoutCards = [
  { key: "push-a" as const, label: "Push workout" },
  { key: "pull-a" as const, label: "Pull workout" },
  { key: "legs-a" as const, label: "Leg A workout" },
  { key: "legs-b" as const, label: "Leg B workout" },
];

export function WorkoutList({ logMode = false }: { logMode?: boolean }) {
  const todayKey = format(new Date(), "yyyy-MM-dd");

  const [filter,setFilter]=useState("All");
  const [rows,setRows]=useState<WorkoutSessionRecord[]>([]);
  useEffect(()=>{listWorkouts().then(setRows).catch(()=>{});},[]);
  const month=rows.filter(w=>w.startedAt.slice(0,7)===todayKey.slice(0,7));
  const sets=rows.flatMap(w=>w.exercises.flatMap(e=>e.sets));
  return <><div className="rd-routines hidden"><div className="rd-stats">{[[rows.length,"Total Workouts"],[month.length,"This Month"],[sets.length?Math.round(sets.filter(s=>s.completed).length/sets.length*100)+"%":"—","Completion"]].map(([v,l])=><div className="rd-card" key={l}><Dumbbell size={20}/><strong>{v}</strong><span>{l}</span></div>)}</div><div className="rd-filter">{["All","Push","Pull","Legs"].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div><Link className="card-btn rd-add" href="/training?section=workouts&mode=log" onClick={e=>{if(window.location.pathname==="/training"){e.preventDefault();window.history.replaceState(null,"","/training?section=workouts&mode=log");window.dispatchEvent(new CustomEvent("form:section-sync"));}}}><Plus size={20}/> Add Workout</Link>{workoutCards.filter(w=>filter==="All"||w.key.startsWith(filter.toLowerCase())).map(({key,label})=><Link key={key} href={(logMode?`/workouts/${key}?date=${todayKey}`:`/workouts/${key}/details`) as Route} className="rd-card rd-action"><Dumbbell size={22}/><div><h3>{label}</h3><p>{WORKOUT_TEMPLATE[key].exercises.length} exercises · {prescribedSetTotal(key)} sets</p></div><ChevronRight size={18}/></Link>)}</div><div className="workout-list-stagger grid gap-4 md:grid-cols-2 min-[1281px]:grid-cols-3">
    {workoutCards.map(({ key, label }, index) => {
      const day = WORKOUT_TEMPLATE[key];
      const href = (logMode ? `/workouts/${key}?date=${todayKey}` : `/workouts/${key}/details`) as Route;
      return <Link href={href} onClick={notifyRouteNavigation} key={key} style={{ animationDelay: `${index * 70}ms` }} className="frost-card group relative flex min-h-48 flex-col justify-between overflow-hidden rounded-[1.5rem] p-6 transition duration-300 ease-out hover:-translate-y-0.5 hover:border-purple/50">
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
          <h2 className="mt-7 text-xl font-medium tracking-tight text-ink">{label}</h2>
          <p className="mt-2 text-sm leading-6 text-muted">{day.exercises.length} exercises for a focused {label.toLowerCase()} session.</p>
        </div>
        <div className="relative mt-6 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3"><div className="min-w-0"><div className="flex min-w-0 flex-wrap items-center gap-1.5">{day.exercises.slice(0, 3).map((exercise) => <span key={exercise.id} title={exercise.name} className="frost-pill w-fit max-w-[6.75rem] shrink truncate rounded-full px-2 py-1 text-[11px] text-muted min-[420px]:max-w-[8rem] md:max-w-[7.25rem] min-[1281px]:max-w-[9rem]">{exercise.name}</span>)}{day.exercises.length > 3 && <span className="frost-pill w-fit shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-[11px] text-muted">+{day.exercises.length - 3} more</span>}</div></div><span className="shrink-0 whitespace-nowrap text-xs font-medium text-muted">{prescribedSetTotal(key)} sets</span></div>
      </Link>;
    })}
  </div></>;
}

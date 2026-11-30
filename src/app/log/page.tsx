"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Dumbbell, ChevronRight, CalendarDays, Flame } from "lucide-react";
import { format, isSameDay, parseISO, addDays } from "date-fns";
import { Calendar } from "@/components/calendar";
import { WORKOUT_BY_WEEKDAY, WORKOUT_TEMPLATE } from "@/features/workouts/data/template";
import { WorkoutList } from "../workouts/workout-list";
import { WorkoutHistory } from "../workouts/history";
import { MeasurementHistory } from "../measurements/history";
import { SectionPageLayout } from "@/components/section-page-layout";
import { listMeasurements } from "@/features/measurements/repository";
import { listWorkouts } from "@/features/workouts/repository";
import { notifyRouteNavigation } from "@/lib/route-loader";
import type { MeasurementRecord, WorkoutSessionRecord } from "@/types";

type LogSection = "workouts" | "workout-history" | "calendar" | "measurement-history";

const sections: [LogSection, string][] = [["calendar", "Calendar"], ["workouts", "Workouts"], ["workout-history", "Workout history"], ["measurement-history", "Measurement history"]];

export default function LogPage() {
  const router = useRouter();
  const [active, setActive] = useState<LogSection>("calendar");
  const [items, setItems] = useState<MeasurementRecord[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutSessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [returnWorkout, setReturnWorkout] = useState<string>();
  const [returnMeasurement, setReturnMeasurement] = useState(false);
  const [workoutLogMode, setWorkoutLogMode] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date>();

  function loadMeasurements() {
    setLoading(true);
    Promise.all([listMeasurements(), listWorkouts()])
      .then(([measurementRows, workoutRows]) => {
        setItems(measurementRows);
        setWorkouts(workoutRows);
      })
      .catch(() => {
        setItems([]);
        setWorkouts([]);
      })
      .finally(() => setLoading(false));
  }

  function selectSection(next: LogSection) {
    setActive(next);
    const params = new URLSearchParams(window.location.search);
    params.set("section", next);
    if (next !== "workouts") {
      params.delete("mode");
      setWorkoutLogMode(false);
    }
    window.history.replaceState(null, "", `/training?${params.toString()}`);
  }

  useEffect(() => {
    const syncSection = () => {
      const params = new URLSearchParams(window.location.search);
      const requestedSection = params.get("section") as LogSection | null;
      setActive(
        requestedSection && sections.some(([id]) => id === requestedSection)
          ? requestedSection
          : "calendar"
      );
      setWorkoutLogMode(params.get("mode") === "log");
    };
    syncSection();
    const requestedWorkout = new URLSearchParams(window.location.search).get("workout");
    const requestedMeasurement = new URLSearchParams(window.location.search).get("measurement");
    if (requestedWorkout) setReturnWorkout(requestedWorkout);
    if (requestedMeasurement) setReturnMeasurement(true);
    loadMeasurements();
    window.addEventListener("popstate", syncSection);
    window.addEventListener("form:section-sync", syncSection);
    return () => {
      window.removeEventListener("popstate", syncSection);
      window.removeEventListener("form:section-sync", syncSection);
    };
  }, []);

  function selectDate(date: Date) {
    const dateKey = format(date, "yyyy-MM-dd");
    if (returnWorkout) {
      notifyRouteNavigation();
      router.push(`/workouts/${returnWorkout}?date=${dateKey}`);
    } else if (returnMeasurement) {
      notifyRouteNavigation();
      router.push(`/measurements?date=${dateKey}`);
    } else if (window.matchMedia("(width < 640px)").matches) {
      setSelectedDate(date);
    }
  }

  const today = new Date();
  const summaryDate = selectedDate ?? today;
  const isToday = isSameDay(summaryDate, today);
  const summaryDateKey = format(summaryDate, "yyyy-MM-dd");
  const loggedWorkout = workouts.find((workout) =>
    isSameDay(parseISO(workout.startedAt), summaryDate)
  );
  const scheduledWorkout = WORKOUT_BY_WEEKDAY[summaryDate.getDay()];
  const workoutKey = loggedWorkout?.dayKey ?? scheduledWorkout;
  const workoutTemplate = workoutKey ? WORKOUT_TEMPLATE[workoutKey] : undefined;
  const workoutLabel = workoutTemplate?.label ?? (workoutKey ? "Workout" : "Rest day");
  const exerciseCount = loggedWorkout?.exercises.length ?? workoutTemplate?.exercises.length ?? 0;
  const setCount = loggedWorkout
    ? loggedWorkout.exercises.reduce((total, exercise) => total + exercise.sets.filter((set) => set.completed).length, 0)
    : workoutTemplate?.exercises.reduce((total, exercise) => total + exercise.sets, 0) ?? 0;
  const measurementLogged = items.some((measurement) => isSameDay(parseISO(measurement.measuredAt), summaryDate));
  const checkInDay = summaryDate.getDay() === 6;
  const measurementStatus = measurementLogged
    ? (isToday ? "Logged today" : "Logged")
    : isToday
      ? (checkInDay ? "Due today" : "Not due today · Next check-in Saturday")
      : (checkInDay ? "Scheduled check-in · Not logged" : "No check-in scheduled");

  const monthly = workouts.filter(w => format(parseISO(w.startedAt),"yyyy-MM") === format(summaryDate,"yyyy-MM"));
  const monthlySets = monthly.reduce((n,w)=>n+w.exercises.reduce((s,e)=>s+e.sets.filter(x=>x.completed).length,0),0);
  const daysLogged = new Set(workouts.map(w=>format(parseISO(w.startedAt),"yyyy-MM-dd")));
  let streak = 0;
  let cursor = daysLogged.has(format(today,"yyyy-MM-dd")) ? today : addDays(today,-1);
  while(daysLogged.has(format(cursor,"yyyy-MM-dd"))){streak++;cursor=addDays(cursor,-1);}
  const markedDates = items.map((item) => parseISO(item.measuredAt));
  const calendarEntries = items.map((item) => {
    const armsLogged = item.leftArmCm != null || item.rightArmCm != null;
    const thighsLogged = item.leftThighCm != null || item.rightThighCm != null;
    const metric = (label: string, value: number | undefined, unit: string) => ({ label, value: value == null ? "—" : `${value} ${unit}`, logged: value != null });
    return { date: parseISO(item.measuredAt), meta: format(parseISO(item.measuredAt), "d MMMM yyyy"), measurements: [metric("Body weight", item.bodyWeightKg, "kg"), metric("Chest", item.chestCm, "cm"), metric("Waist", item.waistCm, "cm"), { label: "Arms", value: armsLogged ? `${item.leftArmCm ?? "—"}/${item.rightArmCm ?? "—"} cm` : "—", logged: armsLogged }, { label: "Thighs", value: thighsLogged ? `${item.leftThighCm ?? "—"}/${item.rightThighCm ?? "—"} cm` : "—", logged: thighsLogged }] };
  }).sort((a, b) => a.date.getTime() - b.date.getTime());

  const selectedMeasurements = calendarEntries.find((entry) => isSameDay(entry.date, summaryDate))?.measurements.filter(({ logged }) => logged) ?? [];

  return <div className="rd-training"><div className="rd-section-title hidden"><p>{sections.find(([id])=>id===active)?.[1]}</p><h1>{active==="calendar"?"Training Calendar":active==="workouts"?"Workout Routines":active==="workout-history"?"Completed Workouts":"Measurement History"}</h1><p>{active==="calendar"?"View your workout schedule and past sessions.":active==="workouts"?"Browse and log your workout routines.":active==="workout-history"?"A chronological record of your training sessions.":"Track your body measurements over time."}</p></div><SectionPageLayout eyebrow="Training" title="Training" description="Track workouts and measurements from one place." items={sections} activeId={active} onSelect={(id) => selectSection(id as LogSection)} sidebarAriaLabel="Log sections" contentAriaLabel={sections.find(([id]) => id === active)?.[1] ?? "Training"} fixedViewport>
    {active === "workouts" && <WorkoutList logMode={workoutLogMode} />}
    {active === "workout-history" && <WorkoutHistory onViewCalendar={() => selectSection("calendar")} />}
    {active === "calendar" && <div className={loading ? "contents max-sm:hidden" : "contents"}><Calendar selectedDate={selectedDate} markedDates={markedDates} measurementDates={markedDates} workoutDates={workouts.map((item) => parseISO(item.startedAt))} entries={calendarEntries} onDateSelect={selectDate} /></div>}
    {active === "calendar" && !loading && (
      <section aria-label={isToday ? "Today in Training" : "Training on " + format(summaryDate, "d MMMM yyyy")} aria-live="polite" className="training-calendar-summary mt-[38px] space-y-5 px-[9px] sm:hidden">
        <div>
          <h2 className="border-l-2 border-purple pl-3 text-sm font-semibold text-ink">Workout</h2>
          <div key={"workout-" + summaryDateKey} className="training-summary-content">
            <p className="mt-2 pl-3 text-sm font-medium text-ink">{workoutLabel}</p>
            <p className="mt-2 pl-3 text-sm text-muted">
              {workoutKey
                ? `${exerciseCount} ${exerciseCount === 1 ? "exercise" : "exercises"} · ${setCount} ${setCount === 1 ? "set" : "sets"} · ${loggedWorkout ? "Logged" : "Not logged"}`
                : `Next session: ${WORKOUT_TEMPLATE["push-a"].label}`}
            </p>
          </div>
        </div>
        <div>
          <h2 className="border-l-2 border-purple pl-3 text-sm font-semibold text-ink">Measurement</h2>
          <div key={"measurement-" + summaryDateKey} className="training-summary-content">
            <p className="mt-2 pl-3 text-sm text-muted">{measurementStatus}</p>
            {selectedDate && selectedMeasurements.length > 0 && (
              <p className="mt-2 pl-3 text-sm text-muted">
                {selectedMeasurements.map(({ label, value }) => `${label} ${value}`).join(" · ")}
              </p>
            )}
          </div>
        </div>
      </section>
    )}
    {active === "calendar" && !loading && <div className="rd-calendar-summary hidden"><h2>{format(summaryDate,"EEE, MMM d, yyyy")}</h2>{workoutKey?<Link href={loggedWorkout? `/workouts/${workoutKey}/history/${loggedWorkout.id}` : `/workouts/${workoutKey}?date=${summaryDateKey}`} className="rd-card rd-action"><Dumbbell size={22}/><div><h3>{workoutLabel}</h3><p>{exerciseCount} exercises · {setCount} sets · {loggedWorkout?"Logged":"Scheduled"}</p></div><ChevronRight size={18}/></Link>:<div className="rd-card">Rest day</div>}<div className="rd-card"><h3>Measurement</h3><p>{measurementStatus}</p>{selectedMeasurements.map(m=><p key={m.label}>{m.label} {m.value}</p>)}</div><div className="rd-heading"><h2>{format(summaryDate,"MMMM yyyy")}</h2><button onClick={()=>selectSection("workout-history")}>View History ›</button></div><div className="rd-stats">{[{Icon:Dumbbell,value:monthly.length,label:"Workouts"},{Icon:CalendarDays,value:monthlySets,label:"Total Sets"},{Icon:Flame,value:streak,label:"Day Streak"}].map(({Icon,value,label})=><div className="rd-card" key={label}><Icon size={20}/><strong>{value}</strong><span>{label}</span></div>)}</div></div>}
    {active === "measurement-history" && <MeasurementHistory onViewCalendar={() => selectSection("calendar")} />}
    {active === "calendar" && loading && <p data-mobile-route-loading="true" className="mt-4 hidden text-sm text-muted sm:block">Loading saved measurements…</p>}
  </SectionPageLayout></div>;
}

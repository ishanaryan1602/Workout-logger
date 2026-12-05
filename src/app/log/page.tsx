"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { format, isSameDay, parseISO } from "date-fns";
import { Calendar } from "@/components/calendar";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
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
  const { current, dayForDate, loading: planLoading } = useWorkoutProgram();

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
    workout.status === "completed" && isSameDay(parseISO(workout.startedAt), summaryDate)
  );
  const scheduledWorkout = dayForDate(summaryDate)?.dayKey;
  const workoutKey = loggedWorkout?.dayKey ?? scheduledWorkout;
  const workoutTemplate = workoutKey ? current(summaryDate)?.days[workoutKey] : undefined;
  const workoutLabel = workoutTemplate?.label ?? (workoutKey ? "Workout" : "Rest day");
  const exerciseCount = loggedWorkout?.exercises.length ?? workoutTemplate?.exercises.length ?? 0;
  const setCount = loggedWorkout
    ? loggedWorkout.exercises.reduce((total, exercise) => total + exercise.sets.filter((set) => set.completed).length, 0)
    : workoutTemplate?.exercises.reduce((total, exercise) => total + exercise.sets, 0) ?? 0;
  const loggedMeasurement = items.find((measurement) => isSameDay(parseISO(measurement.measuredAt), summaryDate));
  const measurementLogged = Boolean(loggedMeasurement);
  const workoutHref = loggedWorkout ? `/workouts/${loggedWorkout.dayKey}/history/${loggedWorkout.id}` : workoutKey ? `/workouts/${workoutKey}?date=${summaryDateKey}` : "/training?section=workouts&mode=log";
  const measurementHref = loggedMeasurement ? `/measurements?view=${loggedMeasurement.id}` : `/measurements?date=${summaryDateKey}`;
  const checkInDay = summaryDate.getDay() === 6;
  const measurementStatus = measurementLogged
    ? (isToday ? "Logged today" : "Logged")
    : isToday
      ? (checkInDay ? "Due today" : "Not due today · Next check-in Saturday")
      : (checkInDay ? "Scheduled check-in · Not logged" : "No check-in scheduled");

  const markedDates = items.map((item) => parseISO(item.measuredAt));
  const calendarEntries = items.map((item) => {
    const armsLogged = item.leftArmCm != null || item.rightArmCm != null;
    const thighsLogged = item.leftThighCm != null || item.rightThighCm != null;
    const metric = (label: string, value: number | undefined, unit: string) => ({ label, value: value == null ? "—" : `${value} ${unit}`, logged: value != null });
    return { date: parseISO(item.measuredAt), meta: format(parseISO(item.measuredAt), "d MMMM yyyy"), measurements: [metric("Body weight", item.bodyWeightKg, "kg"), metric("Chest", item.chestCm, "cm"), metric("Waist", item.waistCm, "cm"), { label: "Arms", value: armsLogged ? `${item.leftArmCm ?? "—"}/${item.rightArmCm ?? "—"} cm` : "—", logged: armsLogged }, { label: "Thighs", value: thighsLogged ? `${item.leftThighCm ?? "—"}/${item.rightThighCm ?? "—"} cm` : "—", logged: thighsLogged }] };
  }).sort((a, b) => a.date.getTime() - b.date.getTime());

  const selectedMeasurements = calendarEntries.find((entry) => isSameDay(entry.date, summaryDate))?.measurements.filter(({ logged }) => logged) ?? [];

  return <SectionPageLayout hideStatus={active === "workouts"} eyebrow="Training" title="Training" description="Track workouts and measurements from one place." items={sections} activeId={active} onSelect={(id) => selectSection(id as LogSection)} sidebarAriaLabel="Log sections" contentAriaLabel={sections.find(([id]) => id === active)?.[1] ?? "Training"} fixedViewport>
    {active === "workouts" && <WorkoutList logMode={workoutLogMode} />}
    {active === "workout-history" && <WorkoutHistory onViewCalendar={() => selectSection("calendar")} />}
    {active === "calendar" && <div className={loading ? "contents max-sm:hidden" : "contents"}><Calendar selectedDate={selectedDate} markedDates={markedDates} measurementDates={markedDates} workoutDates={workouts.filter((item) => item.status === "completed").map((item) => parseISO(item.startedAt))} entries={calendarEntries} onDateSelect={selectDate} /></div>}
    {active === "calendar" && !loading && (
      <section aria-label={isToday ? "Today in Training" : "Training on " + format(summaryDate, "d MMMM yyyy")} aria-live="polite" className="training-calendar-summary mt-[38px] space-y-5 px-[9px] sm:hidden">
        <Link href={workoutHref as Route} onClick={(event) => { if (!workoutKey) { event.preventDefault(); selectSection("workouts"); setWorkoutLogMode(true); window.history.replaceState(null, "", workoutHref); window.dispatchEvent(new CustomEvent("form:section-sync")); } else notifyRouteNavigation(); }} className="block">
          <h2 className="border-l-2 border-purple pl-3 text-sm font-semibold text-ink">Workout</h2>
          <div key={"workout-" + summaryDateKey} className="training-summary-content">
            <p className="mt-2 pl-3 text-sm font-medium text-ink">{workoutLabel}</p>
            <p className="mt-2 pl-3 text-sm text-muted">
              {workoutKey
                ? `${exerciseCount} ${exerciseCount === 1 ? "exercise" : "exercises"} · ${setCount} ${setCount === 1 ? "set" : "sets"} · ${loggedWorkout ? "Logged" : "Not logged"}`
                : `Next session: ${current(summaryDate)?.days["push-a"]?.label ?? "Workout"}`}
            </p>
          </div>
        </Link>
        <Link href={measurementHref as Route} onClick={notifyRouteNavigation} className="block">
          <h2 className="border-l-2 border-purple pl-3 text-sm font-semibold text-ink">Measurement</h2>
          <div key={"measurement-" + summaryDateKey} className="training-summary-content">
            <p className="mt-2 pl-3 text-sm text-muted">{measurementStatus}</p>
            {selectedDate && selectedMeasurements.length > 0 && (
              <p className="mt-2 pl-3 text-sm text-muted">
                {selectedMeasurements.map(({ label, value }) => `${label} ${value}`).join(" · ")}
              </p>
            )}
          </div>
        </Link>
      </section>
    )}
    {active === "measurement-history" && <MeasurementHistory onViewCalendar={() => selectSection("calendar")} />}
    {active === "calendar" && loading && <p data-mobile-route-loading="true" className="mt-4 hidden text-sm text-muted sm:block">Loading saved measurements…</p>}
  </SectionPageLayout>;
}

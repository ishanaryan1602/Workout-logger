"use client";

import { DashboardWorkout } from "./dashboard-workout";
import { TrendCard, TrendSlider, WeekPlanCard } from "./dashboard-trends";
import { useAuth } from "@/components/auth-provider";
import { SyncStatus } from "@/components/sync-status";
import { usePageTrail } from "@/lib/page-trail";


import Link from "next/link";
import type { Route } from "next";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { addDays, endOfDay, format, isAfter, isSameDay, parseISO, startOfDay, startOfWeek } from "date-fns";
import {
  Activity,
  ArrowUpRight,
  CalendarCheck,
  Dumbbell,
  Flame,
  Scale,
} from "lucide-react";
import { Badge, Card, PageHeader } from "@/components/ui";
import { muscleSetBreakdown } from "@/features/workouts/data/muscles";
import { NoProgram } from "@/components/no-program";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { notifyRouteNavigation } from "@/lib/route-loader";
import { listMeasurements } from "@/features/measurements/repository";
import { queryClient, queryKeys } from "@/lib/query-client";
import { distinctProgramDays, programDayForDate } from "@/features/workouts/data/program-repository";
import { listWorkouts } from "@/features/workouts/repository";
import type { MeasurementRecord, WorkoutSessionRecord } from "@/types";

// Phone-only greeting row for the dashboard.
function ProfileHeader() {
  const { user } = useAuth();
  const name = [user?.user_metadata?.full_name, user?.user_metadata?.name, user?.user_metadata?.display_name].find((value): value is string => typeof value === "string" && Boolean(value.trim()))?.trim() ?? user?.email?.split("@")[0] ?? "Athlete";
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("");
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return <div className="dashboard-profile-header mb-6 flex items-center gap-3 sm:hidden">
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-purple/10 text-sm font-semibold text-purple" aria-hidden="true">{initials}</div>
    <div className="min-w-0 flex-1">
      <p className="text-xs text-muted">{greeting}</p>
      <p className="truncate text-base font-semibold text-ink">{name}</p>
    </div><div className="self-end"><SyncStatus /></div>
  </div>;
}

export function DashboardOverview() {
  usePageTrail("Dashboard");
  const router = useRouter();
  const { user } = useAuth();
  const workoutLoggerRef = useRef<{ openScheduled: () => void }>(null);
  const footerEndRef = useRef<HTMLDivElement>(null);
  const [footerDocked, setFooterDocked] = useState(true);
  useEffect(() => {
    const end = footerEndRef.current;
    if (!end) return;
    const observer = new IntersectionObserver(([entry]) => setFooterDocked(!entry.isIntersecting), { threshold: 1 });
    observer.observe(end);
    return () => observer.disconnect();
  }, []);
  const [workouts, setWorkouts] = useState<WorkoutSessionRecord[]>(() => user ? queryClient.getQueryData<WorkoutSessionRecord[]>(queryKeys.workouts(user.id)) ?? [] : []);
  const [measurements, setMeasurements] = useState<MeasurementRecord[]>(() => user ? queryClient.getQueryData<MeasurementRecord[]>(queryKeys.measurements(user.id)) ?? [] : []);
  const [dataReady, setDataReady] = useState(false);
  const [graphProgress, setGraphProgress] = useState(0);
  const { programs, current, next, loading: planLoading } = useWorkoutProgram();

  useEffect(() => {
    let active = true;
    const key = user ? queryKeys.workouts(user.id) : null;
    const update = () => {
      if (!active || !key) return;
      const rows = queryClient.getQueryData<WorkoutSessionRecord[]>(key);
      if (rows) setWorkouts(rows);
    };
    const unsubscribe = queryClient.getQueryCache().subscribe(update);
    update();
    void Promise.allSettled([
      listWorkouts().then((rows) => {
        if (active) setWorkouts(key ? queryClient.getQueryData<WorkoutSessionRecord[]>(key) ?? rows : rows);
      }),
      listMeasurements().then((rows) => {
        if (active) setMeasurements(rows);
      }),
    ]).then(() => {
      if (active) setDataReady(true);
    });
    return () => { active = false; unsubscribe(); };
  }, [user?.id]);

  useEffect(() => {
    if (!dataReady) return;
    let rafId = 0;
    const delayMs = 150;
    const durationMs = 720;
    const startTimer = window.setTimeout(() => {
      const startedAt = performance.now();
      const tick = (now: number) => {
        const elapsed = Math.min(1, (now - startedAt) / durationMs);
        const eased = 1 - Math.pow(1 - elapsed, 3);
        setGraphProgress(eased);
        if (elapsed < 1) {
          rafId = window.requestAnimationFrame(tick);
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }, delayMs);

    return () => {
      window.clearTimeout(startTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [dataReady]);

  const sortedWorkouts = useMemo(
    () =>
      [...workouts].sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      ),
    [workouts]
  );

  const today = new Date();
  const activeProgram = current(today);
  const nextSchedule = next(today);
  const todayLogDate = format(today, "yyyy-MM-dd");
  const nextDay = nextSchedule?.day ?? {
    dayKey: "push-a" as const,
    label: "Push workout",
    weekday: 1,
    weekdays: [1],
    isRestDay: false,
    sortOrder: 1,
    exercises: [],
  };
  const nextKey = nextDay.dayKey;
  const nextDate = nextSchedule?.date ?? today;
  const mobileSessionMuscles = muscleSetBreakdown(nextDay.exercises)
    .slice(0, 2)
    .map((m) => m.label)
    .join(" · ");
  const completedToday = format(nextDate, "yyyy-MM-dd") === todayLogDate && workouts.some(w => w.status === "completed" && isSameDay(parseISO(w.startedAt), today) && programs.find((program) => program.version === w.templateVersion)?.days[w.dayKey]?.label === nextDay.label);
  const useManualLog = completedToday || today.getDay() === 0;
  const nextIsToday = format(nextDate, "yyyy-MM-dd") === todayLogDate;
  const nextWorkoutHref = (activeProgram ? `/workouts/${nextKey}?date=${format(nextDate, "yyyy-MM-dd")}` : "/program") as Route;
  // The training day after the one shown in the Today card.
  const upcoming = nextSchedule ? next(addDays(nextDate, 1)) : undefined;
  const upcomingMuscles = upcoming ? muscleSetBreakdown(upcoming.day.exercises).slice(0, 2).map((m) => m.label).join(" · ") : "";

  const workoutsThisWeek = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    const day = start.getDay() || 7;
    start.setDate(start.getDate() - day + 1);
    start.setHours(0, 0, 0, 0);
    return workouts.filter((item) => new Date(item.startedAt) >= start).length;
  }, [workouts]);

  const totalSetsLogged = useMemo(
    () =>
      workouts.reduce(
        (sum, session) =>
          sum +
          session.exercises.reduce(
            (exSum, exercise) => exSum + exercise.sets.filter((set) => set.completed).length,
            0
          ),
        0
      ),
    [workouts]
  );

  const recentBarHeights = useMemo(() => {
    const recent = [...sortedWorkouts].slice(0, 7).reverse();
    const counts = recent.map((session) =>
      session.exercises.reduce((sum, exercise) => sum + exercise.sets.filter((set) => set.completed).length, 0)
    );
    const max = Math.max(...counts, 1);
    return Array.from({ length: 7 }, (_, index) => {
      const value = counts[index] ?? 0;
      return value ? Math.max(24, Math.round((value / max) * 100)) : 18;
    });
  }, [sortedWorkouts]);

  const currentWeekSeries = useMemo(() => {
    const today = new Date();
    const todayEnd = endOfDay(today);
    const weekStart = startOfWeek(today, { weekStartsOn: 1 });
    let cumulativeSessions = 0;
    let cumulativeSets = 0;

    return Array.from({ length: 7 }, (_, index) => {
      const dayDate = addDays(weekStart, index);
      const isFuture = isAfter(startOfDay(dayDate), todayEnd);
      const dayWorkouts = workouts.filter((session) =>
        isSameDay(parseISO(session.startedAt), dayDate)
      );
      const daySets = dayWorkouts.reduce(
        (sum, session) =>
          sum +
          session.exercises.reduce(
            (exSum, exercise) =>
              exSum + exercise.sets.filter((set) => set.completed).length,
            0
          ),
        0
      );
      const daySessions = dayWorkouts.length;
      if (!isFuture) {
        cumulativeSessions += daySessions;
        cumulativeSets += daySets;
      }

      const splitNames = dayWorkouts
        .map((session) => programs.find((program) => program.version === session.templateVersion)?.days[session.dayKey]?.label ?? session.dayKey)
        .join(", ");
      const planned = programDayForDate(programs, dayDate);

      return {
        id: format(dayDate, "yyyy-MM-dd"),
        label: format(dayDate, "EEE"),
        fullLabel: format(dayDate, "EEE d MMM"),
        isToday: isSameDay(dayDate, today),
        isFuture,
        daySessions,
        daySets,
        cumulativeSessions,
        cumulativeSets,
        splitNames,
        plannedLabel: planned?.label,
        plannedSets: planned?.exercises.reduce((sum, exercise) => sum + exercise.sets, 0) ?? 0,
      };
    });
  }, [workouts, programs]);

  // Body weight is logged weekly, so its trend spans recent check-ins instead of this week's days.
  const weighIns = useMemo(
    () =>
      measurements
        .filter((item) => item.bodyWeightKg != null)
        .sort((a, b) => new Date(a.measuredAt).getTime() - new Date(b.measuredAt).getTime())
        .slice(-7),
    [measurements]
  );

  const weightPoints = weighIns.map((item) => ({
    id: item.id,
    label: format(parseISO(item.measuredAt), "d/M"),
    fullLabel: format(parseISO(item.measuredAt), "EEE d MMM"),
    isToday: isSameDay(parseISO(item.measuredAt), new Date()),
    isFuture: false,
    daySessions: 1,
    daySets: 0,
    cumulativeSessions: 0,
    cumulativeSets: 0,
    splitNames: "",
    value: Number(item.bodyWeightKg),
  }));

  const sortedMeasurements = useMemo(
    () =>
      [...measurements].sort(
        (a, b) => new Date(b.measuredAt).getTime() - new Date(a.measuredAt).getTime()
      ),
    [measurements]
  );
  const latestMeasurement = sortedMeasurements[0];
  // The check-in card has done its job once today has a body weight.
  const weighedToday = measurements.some((item) => item.bodyWeightKg != null && item.measuredAt.slice(0, 10) === format(new Date(), "yyyy-MM-dd"));
  const measurementCheckInStatus = useMemo(() => {
    const now = new Date();
    const todayKey = format(now, "yyyy-MM-dd");
    if (measurements.some((item) => item.measuredAt.slice(0, 10) === todayKey)) {
      return "Entered today";
    }
    const daysUntilSaturday = (6 - now.getDay() + 7) % 7;
    if (daysUntilSaturday === 0) return "Pending today";
    return `In ${daysUntilSaturday} ${daysUntilSaturday === 1 ? "day" : "days"}`;
  }, [measurements]);

  if (planLoading) return null;
  // Without a program the page still renders: measurements and history are real, plan cards show NoProgram.
  if (activeProgram && !nextSchedule) return null;

  const weeklyTarget = Object.values(activeProgram?.days ?? {}).filter((day) => !day.isRestDay).length;
  const weeklyPercent = weeklyTarget ? Math.min(100, Math.round((workoutsThisWeek / weeklyTarget) * 100)) : 0;

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - ((weeklyPercent * graphProgress) / 100) * ringCircumference;
  const waveScaleY = Math.max(0.02, graphProgress);

  return (
    <div className="dashboard-page max-sm:px-[6px]">
      <ProfileHeader />
      <PageHeader
        title="Dashboard"
        status={<SyncStatus />}
        description="Track training consistency, weekly volume, and your next scheduled workout."
        className="mb-8 max-sm:hidden"
      />
      {user && activeProgram && <DashboardWorkout
        key={user.id}
        ref={workoutLoggerRef}
        userId={user.id}
        scheduledDay={nextKey}
        history={workouts}
        onFinish={(workout) => setWorkouts((rows) => [workout, ...rows.filter((row) => row.id !== workout.id)])}
      />}
      <div data-dashboard-summary className="grid items-start gap-4 sm:gap-5 min-[1281px]:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4 max-sm:contents">
        <Card className="dashboard-pair-card dashboard-flat-card sm:hidden max-sm:order-2">{!activeProgram ? <NoProgram compact /> : <div className="grid grid-cols-2 gap-4">
        <Link
          href={`/workouts/${nextKey}/details` as Route}
          onClick={notifyRouteNavigation}
          className="dashboard-mobile-today block"
        >
          <div className="flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-positive">{nextIsToday ? "Today" : "Tomorrow"}</span>
              </div>
              <h3 className="mt-3 text-base font-medium tracking-tight text-ink">
                {nextDay.label}
              </h3>
              <p className="mt-0.5 text-xs text-muted">{mobileSessionMuscles}</p>
            </div>
            <p className="mt-3 text-xs font-medium text-muted">
              {nextDay.exercises.length} exercises · {nextDay.exercises.reduce((total, exercise) => total + exercise.sets, 0)} sets
            </p>
          </div>
        </Link>
        {upcoming && (
          <Link href={`/workouts/${upcoming.day.dayKey}/details` as Route} onClick={notifyRouteNavigation} className="dashboard-mobile-today block">
            <div className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-muted">Upcoming</span></div>
                <h3 className="mt-3 text-base font-medium tracking-tight text-ink">{upcoming.day.label}</h3>
                <p className="mt-0.5 text-xs text-muted">{upcomingMuscles}</p>
              </div>
              <p className="mt-3 text-xs font-medium text-muted">
                {upcoming.day.exercises.length} exercises · {upcoming.day.exercises.reduce((total, exercise) => total + exercise.sets, 0)} sets
              </p>
            </div>
          </Link>
        )}
        </div>}</Card>

        <section
          aria-label="Training summary metrics"
          className="grid gap-4 max-sm:hidden sm:grid-cols-2 min-[1281px]:grid-cols-4"
        >
          <Link href="/training?section=workout-history" onClick={notifyRouteNavigation} className="block">
            <Card className="flex h-full min-h-[11rem] flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">Workouts</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-caution/15 text-caution">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
              <div className="my-2 flex h-14 items-center justify-between px-1">
                {[34, 62, 42, 76, 50, 96, 52, 78, 42, 60, 32].map((base, i) => {
                  const weight = recentBarHeights[i % recentBarHeights.length] ?? base;
                  const target = Math.round(base * 0.72 + weight * 0.28);
                  const local = Math.max(0, Math.min(1, (graphProgress - i * 0.03) / 0.72));
                  return (
                    <span
                      key={i}
                      className={`w-[3px] rounded-full ${workouts.length > 0 ? "bg-caution" : "bg-muted/35"}`}
                      style={{
                        height: `${Math.max(10, target * local)}%`,
                        opacity: workouts.length > 0 ? (i % 2 === 1 ? 0.92 : 0.42) : 0.45,
                      }}
                    />
                  );
                })}
              </div>
              <p className="text-xl font-semibold tracking-tight tabular-nums text-caution">
                {workouts.length}{" "}
                <span className="text-xs font-normal text-muted">sessions</span>
              </p>
            </Card>
          </Link>

          <Link href={nextWorkoutHref} onClick={notifyRouteNavigation} className="block">
            <Card className="flex h-full min-h-[11rem] flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">Next split</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-negative/15 text-negative">
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
              <svg viewBox="0 0 120 44" preserveAspectRatio="none" className="my-2 h-14 w-full" aria-hidden="true">
                <path
                  d="M2 24 H20 L27 17 L32 24 L37 7 L43 39 L49 16 L54 24 H70 L77 17 L82 24 L87 7 L93 39 L99 16 L104 24 H118"
                  transform={`translate(0 ${24 * (1 - waveScaleY)}) scale(1 ${waveScaleY})`}
                  fill="none"
                  stroke="hsl(var(--negative))"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              <p className="truncate text-xl font-semibold tracking-tight text-negative">
                {activeProgram ? nextDay.label.replace(" workout", "") : "—"}{" "}
                <span className="text-xs font-normal text-muted">workout</span>
              </p>
            </Card>
          </Link>

          <Link href="/training?section=workout-history" onClick={notifyRouteNavigation} className="block">
            <Card className="flex h-full min-h-[11rem] flex-col p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">Weekly goal</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-positive/15 text-positive">
                  <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-1 items-center justify-center pt-2">
                <div className="relative flex h-[6.25rem] w-[6.25rem] items-center justify-center">
                  <svg viewBox="0 0 96 96" className="h-[6.25rem] w-[6.25rem] -rotate-90" aria-hidden="true">
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      fill="none"
                      stroke="hsl(var(--positive) / .16)"
                      strokeWidth="7"
                    />
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      fill="none"
                      stroke="hsl(var(--positive))"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <div className="absolute flex flex-col items-center text-center">
                    <span className="text-xl font-semibold leading-none tabular-nums text-positive">
                      {workoutsThisWeek}/{weeklyTarget}
                    </span>
                    <span className="mt-1 text-[11px] text-muted">Sessions</span>
                  </div>
                </div>
              </div>
            </Card>
          </Link>

          <Link href="/training?section=workout-history" onClick={notifyRouteNavigation} className="block">
            <Card className="flex h-full min-h-[11rem] flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">Total sets</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-purple/15 text-purple">
                  <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
              <div className="my-2 flex h-14 items-center justify-between px-1">
                {[30, 56, 38, 72, 46, 94, 54, 82, 40, 64, 34].map((base, i) => {
                  const weight = recentBarHeights[i % recentBarHeights.length] ?? base;
                  const target = Math.round(base * 0.72 + weight * 0.28);
                  const local = Math.max(0, Math.min(1, (graphProgress - i * 0.03) / 0.72));
                  return (
                    <span
                      key={i}
                      className={`w-[3px] rounded-full ${totalSetsLogged > 0 ? "bg-purple" : "bg-muted/35"}`}
                      style={{
                        height: `${Math.max(10, target * local)}%`,
                        opacity: totalSetsLogged > 0 ? (i % 2 === 1 ? 0.92 : 0.42) : 0.45,
                      }}
                    />
                  );
                })}
              </div>
              <p className="text-xl font-semibold tracking-tight tabular-nums text-purple">
                {totalSetsLogged}{" "}
                <span className="text-xs font-normal text-muted">sets</span>
              </p>
            </Card>
          </Link>
        </section>

        <section
          aria-label="Volume progress and next session"
          className="grid gap-4 max-sm:contents"
        >
          <div className="min-w-0 max-sm:order-1 sm:h-full">
            <TrendSlider>
              <WeekPlanCard
                title={<Link href="/training?section=workout-history" onClick={notifyRouteNavigation}>Weekly progress</Link>}
                points={currentWeekSeries.map((day) => ({ ...day, value: day.cumulativeSessions }))}
                progress={graphProgress}
              />
              <TrendCard
                kind="weight"
                title="Body check-in"
                subtitle={weighIns.length ? `Latest: ${weighIns[weighIns.length - 1].bodyWeightKg} kg · ${weighIns.length === 1 ? "1 check-in so far" : `last ${weighIns.length} check-ins`}` : "No body weight logged yet"}
                points={weightPoints}
                weeklyTarget={weeklyTarget}
                progress={graphProgress}
              />
            </TrendSlider>
          </div>
        </section>



        <section aria-label="Program splits" className="pt-5 max-sm:hidden">
          <h2 className="mb-2.5 text-base font-medium tracking-tight text-ink">Workout splits</h2>
          {!activeProgram ? <NoProgram compact /> : <div className="grid gap-4 sm:grid-cols-2 min-[1281px]:grid-cols-4">
            {distinctProgramDays(activeProgram).map((day, index) => ({ key: day.dayKey, dayLabel: `Split ${String(index + 1).padStart(2, "0")}` })).map(({ key, dayLabel }) => {
              const split = activeProgram.days[key];
              const isNext = key === nextKey || split.label === nextDay.label;
              const muscles = muscleSetBreakdown(split.exercises)
                .slice(0, 2)
                .map((m) => m.label)
                .join(" · ");
              return (
                <Link
                  key={key}
                  href={`/workouts/${key}/details` as Route}
                  onClick={notifyRouteNavigation}
                  className="block"
                >
                  <Card
                    className={`flex h-full flex-col justify-between p-4 ${
                      isNext
                        ? "border-purple/50 shadow-[inset_0_1px_0_hsl(var(--purple)/.28),0_12px_32px_-16px_hsl(var(--purple)/.35)]"
                        : ""
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={isNext ? "positive" : "neutral"}>
                          {isNext ? "Next" : dayLabel}
                        </Badge>
                        <ArrowUpRight className="h-4 w-4 text-muted" aria-hidden="true" />
                      </div>
                      <h3 className="mt-3 text-base font-medium tracking-tight text-ink">
                        {split.label}
                      </h3>
                      <p className="mt-0.5 text-xs text-muted">{muscles}</p>
                    </div>
                    <p className="mt-3 text-xs font-medium text-muted">
                      {split.exercises.length} exercises · {split.exercises.reduce((total, exercise) => total + exercise.sets, 0)} sets
                    </p>
                  </Card>
                </Link>
              );
            })}
          </div>}
        </section>
      </div>

      <aside className="space-y-4 max-sm:contents">
        {!weighedToday && <div className="checkin-card-link hidden sm:block">
          <Card className="flex flex-col justify-between p-5 max-sm:p-4">
            {(() => {
              const entered = measurementCheckInStatus === "Entered today";
              const pendingToday = measurementCheckInStatus === "Pending today";

              return (
                <div className="sm:hidden">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-medium leading-tight tracking-tight text-ink">
                        Body check-in
                      </h2>
                      <p className="mt-1 truncate text-xs text-muted">
                        {latestMeasurement
                          ? `Last logged · ${format(parseISO(latestMeasurement.measuredAt), "d MMM yyyy")}`
                          : "No check-ins yet"}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 pt-0.5 text-[11px] font-medium ${
                        entered ? "text-positive" : pendingToday ? "text-caution" : "text-muted"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          entered ? "bg-positive" : pendingToday ? "bg-caution" : "bg-muted/60"
                        }`}
                      />
                      {entered ? "Done" : pendingToday ? "Due today" : measurementCheckInStatus}
                    </span>
                  </div>

                  <Link href="/measurements" onClick={notifyRouteNavigation} className="card-btn mt-4 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-medium focus-visible:ring-2 focus-visible:ring-purple">
                    {entered ? "View measurements" : "Log measurement"}
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              );
            })()}

            <div className="hidden sm:block">
              <div className="flex items-center justify-between gap-2">
                <Badge>Measurements</Badge>
                <span className="text-xs text-muted">{measurementCheckInStatus}</span>
              </div>
              <h2 className="mt-3 text-xl font-medium tracking-tight text-ink">
                Body check-in
              </h2>
              <p className="mt-1 text-xs text-muted">
                {latestMeasurement
                  ? `Last logged ${format(parseISO(latestMeasurement.measuredAt), "d MMM yyyy")}`
                  : "Weight, waist & physique log"}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xl font-semibold tracking-tight tabular-nums text-ink">
                    {latestMeasurement?.bodyWeightKg != null ? (
                      <>
                        {latestMeasurement.bodyWeightKg}{" "}
                        <span className="text-xs font-normal text-muted">kg</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </p>
                  <p className="text-xs text-muted">Latest weight</p>
                </div>
                <div>
                  <p className="text-xl font-semibold tracking-tight tabular-nums text-ink">
                    {measurements.length}{" "}
                    <span className="text-xs font-normal text-muted">
                      {measurements.length === 1 ? "entry" : "entries"}
                    </span>
                  </p>
                  <p className="text-xs text-muted">Saturday check-ins</p>
                </div>
              </div>
            </div>

            <Link href="/measurements" onClick={notifyRouteNavigation} className="card-btn mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-medium max-sm:hidden focus-visible:ring-2 focus-visible:ring-purple">
              Log measurement <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>
        </div>}

        <div
          role="link"
          tabIndex={0}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) return;
            notifyRouteNavigation();
            router.push("/training?section=workout-history");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !(event.target as HTMLElement).closest("a")) {
              notifyRouteNavigation();
              router.push("/training?section=workout-history");
            }
          }}
          className="cursor-pointer max-sm:hidden"
        >
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-medium tracking-tight text-ink">Recent sessions</h2>
              <Link
                href="/training?section=workout-history"
                onClick={notifyRouteNavigation}
                className="text-xs font-medium text-muted transition hover:text-ink"
              >
                View all
              </Link>
            </div>
            <div className="mt-3 space-y-1.5">
              {sortedWorkouts.length > 0 ? (
                sortedWorkouts.slice(0, 3).map((item) => {
                  const split = programs.find((program) => program.version === item.templateVersion)?.days[item.dayKey];
                  const setsCount = item.exercises.reduce(
                    (sum, exercise) => sum + exercise.sets.filter((set) => set.completed).length,
                    0
                  );
                  return (
                    <Link
                      key={item.id}
                      href={`/workouts/${item.dayKey}/history/${item.id}` as Route}
                      onClick={notifyRouteNavigation}
                      className="group -mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition hover:bg-white/[0.04]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple/15 text-purple">
                          <Dumbbell className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink transition group-hover:text-purple">
                            {split?.label ?? item.dayKey}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            {format(parseISO(item.startedAt), "d MMM yyyy")} · {setsCount} sets
                          </p>
                        </div>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-muted transition group-hover:text-ink" aria-hidden="true" />
                    </Link>
                  );
                })
              ) : (
                <p className="py-2 text-xs text-muted">No logged sessions yet.</p>
              )}
            </div>
          </Card>
        </div>
      </aside>
      </div>
        <div data-dashboard-footer className="dashboard-mobile-actions sticky bottom-0 z-30 grid grid-cols-2 gap-3 sm:hidden" data-docked={footerDocked}>
          <Link href={user && activeProgram && !useManualLog ? "#dashboard-workout" : "/training?section=workouts&mode=log"} data-no-press className="card-btn dashboard-footer-action">
            Log session
          </Link>
          <Link href={`/measurements?date=${todayLogDate}`} data-no-press className="card-btn dashboard-footer-action">
            Log measurement
          </Link>
        </div>
      <div ref={footerEndRef} className="h-px sm:hidden" aria-hidden="true" />
    </div>
  );
}

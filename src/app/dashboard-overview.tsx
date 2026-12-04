"use client";

import { DashboardWorkout } from "./dashboard-workout";
import { useAuth } from "@/components/auth-provider";
import { SyncStatus } from "@/components/sync-status";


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
import { Calendar } from "@/components/calendar";
import { Badge, Card, PageHeader } from "@/components/ui";
import { muscleSetBreakdown } from "@/features/workouts/data/muscles";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { notifyRouteNavigation } from "@/lib/route-loader";
import { listMeasurements } from "@/features/measurements/repository";
import { queryClient, queryKeys } from "@/lib/query-client";
import { listWorkouts } from "@/features/workouts/repository";
import type { MeasurementRecord, WorkoutSessionRecord } from "@/types";

const SPLIT_CARDS: Array<{ key: "push-a" | "pull-a" | "legs-a" | "push-b" | "pull-b"; dayLabel: string }> = [
  { key: "push-a", dayLabel: "Split 01" },
  { key: "pull-a", dayLabel: "Split 02" },
  { key: "legs-a", dayLabel: "Split 03" },
  { key: "push-b", dayLabel: "Split 04" },
  { key: "pull-b", dayLabel: "Split 05" },
];

export function DashboardOverview() {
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
  const [activeChartIndex, setActiveChartIndex] = useState<number | null>(null);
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
  const profileName = [user?.user_metadata?.full_name, user?.user_metadata?.name, user?.user_metadata?.display_name].find((value): value is string => typeof value === "string" && Boolean(value.trim()))?.trim() ?? user?.email?.split("@")[0] ?? "Athlete";
  const profileInitials = profileName.split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("");
  const greeting = today.getHours() < 12 ? "Good morning" : today.getHours() < 17 ? "Good afternoon" : "Good evening";
  const todayLogDate = format(today, "yyyy-MM-dd");
  const nextDay = nextSchedule?.day ?? {
    dayKey: "push-a" as const,
    label: "Push workout",
    weekday: 1,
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
  const nextWorkoutHref = `/workouts/${nextKey}?date=${format(nextDate, "yyyy-MM-dd")}` as Route;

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
      };
    });
  }, [workouts, programs]);

  const svgSeries = useMemo(() => {
    const width = 800;
    const height = 220;
    const padY = 24;
    const baselineY = height - padY;
    const targetSessions = 6;
    const maxSessions = Math.max(
      targetSessions,
      ...currentWeekSeries.map((day) => day.cumulativeSessions)
    );

    const coords = currentWeekSeries.map((day, index) => {
      const x = (index / (currentWeekSeries.length - 1)) * width;
      const targetY = !day.isFuture
        ? baselineY - (day.cumulativeSessions / maxSessions) * (height - padY * 2)
        : baselineY - (day.cumulativeSessions / maxSessions) * (height - padY * 2);
      const y = baselineY + (targetY - baselineY) * graphProgress;
      return { ...day, x, y };
    });

    const targetGoalY =
      baselineY - (targetSessions / maxSessions) * (height - padY * 2);

    const smoothCurve = (pts: Array<{ x: number; y: number }>) =>
      pts.reduce((acc, point, index, arr) => {
        if (index === 0) return `M ${point.x} ${point.y}`;
        const prev = arr[index - 1];
        const cx = (prev.x + point.x) / 2;
        return `${acc} C ${cx} ${prev.y}, ${cx} ${point.y}, ${point.x} ${point.y}`;
      }, "");

    const hasAnyThisWeek = coords.some((d) => !d.isFuture && d.cumulativeSessions > 0);
    const reachedCoords = coords.filter((d) => !d.isFuture);
    const futureStartIndex = Math.max(0, reachedCoords.length - 1);
    const futureCoords = hasAnyThisWeek ? coords.slice(futureStartIndex) : coords;

    const activePath =
      hasAnyThisWeek && reachedCoords.length >= 2 ? smoothCurve(reachedCoords) : "";
    const activeAreaPath = activePath
      ? `${activePath} L ${reachedCoords[reachedCoords.length - 1].x} ${baselineY} L ${reachedCoords[0].x} ${baselineY} Z`
      : "";
    const emptyPath = futureCoords.length >= 2 ? smoothCurve(futureCoords) : "";

    return { width, height, targetGoalY, coords, emptyPath, activePath, activeAreaPath };
  }, [currentWeekSeries, graphProgress]);

  const workoutDates = useMemo(
    () =>
      workouts.filter((item) => item.status === "completed").map((item) => parseISO(item.startedAt)),
    [workouts]
  );
  const measurementDates = useMemo(
    () => measurements.map((item) => parseISO(item.measuredAt)),
    [measurements]
  );
  const sortedMeasurements = useMemo(
    () =>
      [...measurements].sort(
        (a, b) => new Date(b.measuredAt).getTime() - new Date(a.measuredAt).getTime()
      ),
    [measurements]
  );
  const latestMeasurement = sortedMeasurements[0];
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

  if (planLoading || !activeProgram || !nextSchedule) return null;

  const weeklyTarget = Object.values(activeProgram.days).filter((day) => !day.isRestDay).length;
  const weeklyPercent = Math.min(100, Math.round((workoutsThisWeek / weeklyTarget) * 100));

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - ((weeklyPercent * graphProgress) / 100) * ringCircumference;
  const waveScaleY = Math.max(0.02, graphProgress);
  const todaySummaryPoint =
    svgSeries.coords.find((day) => day.isToday) ?? svgSeries.coords[svgSeries.coords.length - 1];
  const highlightedPoint =
    activeChartIndex !== null ? svgSeries.coords[activeChartIndex] : todaySummaryPoint;

  return (
    <div className="dashboard-page max-sm:px-[6px]">
      <div className="dashboard-profile-header mb-6 flex items-center gap-3 sm:hidden">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-purple/10 text-sm font-semibold text-purple" aria-hidden="true">{profileInitials}</div>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">{greeting}</p>
          <p className="truncate text-base font-semibold text-ink">{profileName}</p>
        </div><div className="self-end"><SyncStatus /></div>
      </div>
      <PageHeader
        title="Dashboard"
        description="Track training consistency, weekly volume, and your next scheduled workout."
        className="mb-8 max-sm:hidden"
      />
      {user && <DashboardWorkout
        key={user.id}
        ref={workoutLoggerRef}
        userId={user.id}
        scheduledDay={nextKey}
        history={workouts}
        onFinish={(workout) => setWorkouts((rows) => [workout, ...rows.filter((row) => row.id !== workout.id)])}
      />}
      <div data-dashboard-summary className="grid items-start gap-4 sm:gap-5 min-[1281px]:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4 max-sm:contents">
        <Link
          href={`/workouts/${nextKey}/details` as Route}
          onClick={notifyRouteNavigation}
          className="dashboard-mobile-today block sm:hidden max-sm:order-1"
        >
          <Card className="flex flex-col justify-between border-purple/50 p-4 shadow-[inset_0_1px_0_hsl(var(--purple)/.28),0_12px_32px_-16px_hsl(var(--purple)/.35)]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <Badge tone="positive" className="-ml-[3px] rounded-[7px] border-0 bg-paper">{nextIsToday ? "Today" : "Tomorrow"}</Badge>
                <ArrowUpRight className="h-4 w-4 text-muted" aria-hidden="true" />
              </div>
              <h3 className="mt-3 text-base font-medium tracking-tight text-ink">
                {nextDay.label}
              </h3>
              <p className="mt-0.5 text-xs text-muted">{mobileSessionMuscles}</p>
            </div>
            <p className="mt-3 text-xs font-medium text-muted">
              {nextDay.exercises.length} exercises · {nextDay.exercises.reduce((total, exercise) => total + exercise.sets, 0)} sets
            </p>
          </Card>
        </Link>

        <section
          aria-label="Training summary metrics"
          className="grid gap-4 max-sm:hidden sm:grid-cols-2 min-[1281px]:grid-cols-4"
        >
          <Link href="/training?section=workout-history" onClick={notifyRouteNavigation} className="block">
            <Card className="flex h-full min-h-[11rem] flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">Workouts</span>
                <SyncStatus contextual />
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
                <SyncStatus contextual />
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
                {nextDay.label.replace(" workout", "")}{" "}
                <span className="text-xs font-normal text-muted">workout</span>
              </p>
            </Card>
          </Link>

          <Link href="/training?section=workout-history" onClick={notifyRouteNavigation} className="block">
            <Card className="flex h-full min-h-[11rem] flex-col p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">Weekly goal</span>
                <SyncStatus contextual />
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
                <SyncStatus contextual />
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
          className="grid gap-4 max-sm:contents min-[1281px]:grid-cols-[1.35fr_.95fr]"
        >
          <Link href="/training?section=workout-history" onClick={notifyRouteNavigation} className="block h-full max-sm:order-3">
            <Card className="flex h-full min-h-[22rem] flex-col justify-between p-5">
              <div className="flex flex-wrap items-start justify-between gap-2 sm:items-center sm:gap-3">
                <div>
                  <h2 className="text-base font-medium tracking-tight text-ink">
                    Weekly progress
                  </h2>
                  <SyncStatus contextual />
                  <p className="mt-0.5 text-xs text-muted">
                    This week’s completed sessions toward your 6-session goal
                  </p>
                </div>
                {highlightedPoint && (
                  <div className="hidden sm:block"><Badge tone="neutral">
                    {highlightedPoint.isFuture
                      ? `${highlightedPoint.fullLabel} · Upcoming`
                      : highlightedPoint.daySessions > 0
                        ? `${highlightedPoint.fullLabel} · ${highlightedPoint.splitNames} · ${highlightedPoint.daySets} sets (${highlightedPoint.cumulativeSessions}/${weeklyTarget})`
                        : `${highlightedPoint.fullLabel} · ${highlightedPoint.cumulativeSessions}/${weeklyTarget} sessions · ${highlightedPoint.cumulativeSets} sets`}
                  </Badge></div>
                )}
              </div>

              <div className="mt-4 px-1">
                <div className="relative h-60 w-full">
                  <svg
                    viewBox={`0 0 ${svgSeries.width} ${svgSeries.height}`}
                    preserveAspectRatio="none"
                    className="h-full w-full overflow-visible"
                    role="img"
                    aria-label="Weekly workouts completed curve"
                  >
                    <defs>
                      <linearGradient
                        id="dashboard-volume-fill"
                        gradientUnits="userSpaceOnUse"
                        x1="0"
                        y1="24"
                        x2="0"
                        y2="196"
                      >
                        <stop offset="0%" stopColor="hsl(var(--purple))" stopOpacity="0.16" />
                        <stop offset="50%" stopColor="hsl(var(--purple))" stopOpacity="0.06" />
                        <stop offset="85%" stopColor="hsl(var(--purple))" stopOpacity="0.015" />
                        <stop offset="100%" stopColor="hsl(var(--purple))" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    {[0.25, 0.5, 0.75].map((ratio) => (
                      <line
                        key={ratio}
                        x1="0"
                        x2={svgSeries.width}
                        y1={svgSeries.height * ratio}
                        y2={svgSeries.height * ratio}
                        stroke="hsl(var(--line) / .45)"
                        strokeDasharray="3 4"
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                    <line
                      x1="0"
                      x2={svgSeries.width}
                      y1={svgSeries.targetGoalY}
                      y2={svgSeries.targetGoalY}
                      stroke="hsl(var(--positive) / .38)"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                      vectorEffect="non-scaling-stroke"
                    />
                    {svgSeries.emptyPath && (
                      <path
                        d={svgSeries.emptyPath}
                        fill="none"
                        stroke="hsl(var(--muted) / .38)"
                        strokeWidth="2"
                        strokeDasharray="5 5"
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    {svgSeries.activeAreaPath && (
                      <path d={svgSeries.activeAreaPath} fill="url(#dashboard-volume-fill)" />
                    )}
                    {svgSeries.activePath && (
                      <path
                        d={svgSeries.activePath}
                        fill="none"
                        stroke="hsl(var(--purple))"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </svg>
                  {svgSeries.coords.map((point, index) => {
                    const isHighlighted = highlightedPoint?.id === point.id;
                    const leftPercent = (index / (svgSeries.coords.length - 1)) * 100;
                    const topPercent = (point.y / svgSeries.height) * 100;
                    return (
                      <span
                        key={point.id}
                        onMouseEnter={() => setActiveChartIndex(index)}
                        onMouseLeave={() => setActiveChartIndex(null)}
                        className="absolute -translate-x-1/2 -translate-y-1/2 p-1.5"
                        style={{ left: `${leftPercent}%`, top: `${topPercent}%` }}
                      >
                        <span
                          className={`block rounded-full border-2 transition-transform ${
                            point.isFuture
                              ? `h-2 w-2 bg-paper ${isHighlighted ? "scale-110 border-muted/75" : "border-muted/40"}`
                              : point.daySessions > 0
                                ? `border-purple bg-purple ${isHighlighted ? "h-2.5 w-2.5 scale-110" : "h-2.5 w-2.5"}`
                                : `border-purple bg-paper ${isHighlighted ? "h-2.5 w-2.5 scale-110" : "h-2 w-2"}`
                          }`}
                        />
                      </span>
                    );
                  })}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted">
                  {svgSeries.coords.map((point) => (
                    <span
                      key={point.id}
                      className={
                        point.isToday
                          ? "font-medium text-ink"
                          : point.isFuture
                            ? "opacity-45"
                            : undefined
                      }
                    >
                      {point.label}
                    </span>
                  ))}
                </div>
              </div>
            </Card>
          </Link>

          <Link href="/training?section=calendar" onClick={notifyRouteNavigation} className="block h-full max-sm:order-4">
            <Card className="mobile-calendar-card flex h-full min-h-[22rem] flex-col p-5">
              <Calendar
                variant="compact"
                workoutDates={workoutDates}
                measurementDates={measurementDates}
              />
            </Card>
          </Link>
        </section>



        <section aria-label="Program splits" className="pt-5 max-sm:hidden">
          <h2 className="mb-2.5 text-base font-medium tracking-tight text-ink">Workout splits</h2>
          <div className="grid gap-4 sm:grid-cols-2 min-[1281px]:grid-cols-4">
            {SPLIT_CARDS.map(({ key, dayLabel }) => {
              const split = activeProgram.days[key];
              const isNext = key === nextKey;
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
          </div>
        </section>
      </div>

      <aside className="space-y-4 max-sm:contents">
        <Link href="/measurements" onClick={notifyRouteNavigation} className={`checkin-card-link ${today.getDay() === 6 ? "block max-sm:order-2" : "hidden sm:block"}`}>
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

                  <span className="card-btn mt-4 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-medium">
                    {entered ? "View measurements" : "Log measurement"}
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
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

            <span className="card-btn mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-medium max-sm:hidden">
              Log measurement <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </Card>
        </Link>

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
              <SyncStatus contextual />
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
          <Link href={user && !useManualLog ? "#dashboard-workout" : "/training?section=workouts&mode=log"} data-no-press className="card-btn dashboard-footer-action">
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

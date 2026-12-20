"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/components/auth-provider";
import { listWorkouts } from "@/features/workouts/repository";
import { queryClient, queryKeys } from "@/lib/query-client";
import type { WorkoutSessionRecord } from "@/types";
import {
  clearWorkoutProgramCache,
  loadWorkoutPrograms,
  nextProgramDay,
  programDay,
  programDayForDate,
  programForDate,
  type ProgramDay,
  type WorkoutProgram,
} from "./program-repository";

type WorkoutProgramContextValue = {
  programs: WorkoutProgram[];
  loading: boolean;
  error: Error | null;
  reload: () => void;
  current: (date?: Date | string) => WorkoutProgram | undefined;
  day: (dayKey: string, version?: number) => ProgramDay | undefined;
  dayForDate: (date: Date) => ProgramDay | undefined;
  next: (date: Date) => { day: ProgramDay; date: Date; isToday: boolean } | undefined;
};

const WorkoutProgramContext = createContext<WorkoutProgramContextValue>({
  programs: [],
  loading: true,
  error: null,
  reload: () => {},
  current: () => undefined,
  day: () => undefined,
  dayForDate: () => undefined,
  next: () => undefined,
});

export function WorkoutProgramProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [programs, setPrograms] = useState<WorkoutProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [workouts, setWorkouts] = useState<WorkoutSessionRecord[]>();

  // Completed workouts decide which scheduled days were already done early.
  useEffect(() => {
    if (!user) { setWorkouts(undefined); return; }
    const key = queryKeys.workouts(user.id);
    const read = () => setWorkouts(queryClient.getQueryData<WorkoutSessionRecord[]>(key));
    const unsubscribe = queryClient.getQueryCache().subscribe(read);
    read();
    void listWorkouts().catch(() => undefined);
    return unsubscribe;
  }, [user]);
  const done = useMemo(() => (workouts ?? []).filter((workout) => workout.status === "completed"), [workouts]);

  useEffect(() => {
    if (authLoading) return;
    // The module cache is per tab, not per user: drop it when the signed-in user changes.
    clearWorkoutProgramCache();
    let active = true;
    setLoading(true);
    if (!user) {
      void loadWorkoutPrograms()
        .then((rows) => { if (active) setPrograms(rows); })
        .catch((failure) => { if (active) setError(failure instanceof Error ? failure : new Error("Could not load workout program")); })
        .finally(() => { if (active) setLoading(false); });
      return () => { active = false; };
    }
    void loadWorkoutPrograms()
      .then((rows) => { if (active) setPrograms(rows); })
      .catch((failure) => {
        if (!active) return;
        setError(failure instanceof Error ? failure : new Error("Could not load workout program"));
        setPrograms([]);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authLoading, user, reloadKey]);

  const value = useMemo<WorkoutProgramContextValue>(() => ({
    programs,
    loading: loading || authLoading,
    error,
    reload: () => setReloadKey((key) => key + 1),
    current: (date = new Date()) => programForDate(programs, date),
    day: (dayKey, version) => version == null
      ? programForDate(programs, new Date())?.days[dayKey]
      : programDay(programs, version, dayKey),
    dayForDate: (date) => programDayForDate(programs, date),
    next: (date) => nextProgramDay(programs, date, done),
  }), [authLoading, done, error, loading, programs]);

  return <WorkoutProgramContext.Provider value={value}>{children}</WorkoutProgramContext.Provider>;
}

export function useWorkoutProgram() {
  return useContext(WorkoutProgramContext);
}

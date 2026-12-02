"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/components/auth-provider";
import {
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
  current: (date?: Date | string) => WorkoutProgram | undefined;
  day: (dayKey: string, version?: number) => ProgramDay | undefined;
  dayForDate: (date: Date) => ProgramDay | undefined;
  next: (date: Date) => { day: ProgramDay; date: Date; isToday: boolean } | undefined;
};

const WorkoutProgramContext = createContext<WorkoutProgramContextValue>({
  programs: [],
  loading: true,
  error: null,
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

  useEffect(() => {
    if (authLoading) return;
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
  }, [authLoading, user]);

  const value = useMemo<WorkoutProgramContextValue>(() => ({
    programs,
    loading: loading || authLoading,
    error,
    current: (date = new Date()) => programForDate(programs, date),
    day: (dayKey, version) => version == null
      ? programForDate(programs, new Date())?.days[dayKey]
      : programDay(programs, version, dayKey),
    dayForDate: (date) => programDayForDate(programs, date),
    next: (date) => nextProgramDay(programs, date),
  }), [authLoading, error, loading, programs]);

  return <WorkoutProgramContext.Provider value={value}>{children}</WorkoutProgramContext.Provider>;
}

export function useWorkoutProgram() {
  return useContext(WorkoutProgramContext);
}

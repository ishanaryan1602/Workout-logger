"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { listPersonalRecords, type PersonalRecord } from "@/features/personal-records/repository";
import { previousWorkoutSets, setHint } from "@/features/workouts/draft-repository";
import { listWorkouts } from "@/features/workouts/repository";
import type { WorkoutSessionRecord } from "@/types";

/**
 * Placeholder weight/reps per set: last workout's set, else the saved PR.
 * Pass `history` when the caller already has it; otherwise it is loaded here.
 */
export function useSetHints(history?: WorkoutSessionRecord[]) {
  const [records, setRecords] = useState<Map<string, PersonalRecord>>(() => new Map());
  const [loadedHistory, setLoadedHistory] = useState<WorkoutSessionRecord[]>([]);
  const needsHistory = history === undefined;

  useEffect(() => {
    let live = true;
    void listPersonalRecords().then((next) => { if (live) setRecords(next); });
    if (needsHistory) void listWorkouts().then((next) => { if (live) setLoadedHistory(next); }).catch(() => undefined);
    return () => { live = false; };
  }, [needsHistory]);

  const previous = useMemo(() => previousWorkoutSets(history ?? loadedHistory), [history, loadedHistory]);
  return useCallback((exerciseId: string, setNumber: number) => setHint(previous, records, exerciseId, setNumber), [previous, records]);
}

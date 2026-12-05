"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { format } from "date-fns";
import { useAuth } from "@/components/auth-provider";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { inReminderWindow, loggedOn } from "@/features/workouts/reminder";
import { listWorkouts } from "@/features/workouts/repository";
import { toast } from "@/lib/toast";

// In memory on purpose: a reload shows the reminder again, the minute timer and navigation do not.
let shownOn: string | null = null;

/** Once per page load, while the app is open, nudges the user to log a due workout. */
export function WorkoutReminder() {
  const { user } = useAuth();
  const { dayForDate } = useWorkoutProgram();
  // Never cover a workout page, where the user may be mid-log.
  const onWorkoutPage = usePathname().startsWith("/workouts/");

  useEffect(() => {
    if (!user || onWorkoutPage) return;
    let active = true;
    const check = async () => {
      const now = new Date();
      const day = dayForDate(now);
      const today = format(now, "yyyy-MM-dd");
      if (document.hidden || !day || !inReminderWindow(now) || shownOn === today) return;
      const workouts = await listWorkouts();
      // Check again: another check may have shown it while this one was loading.
      if (!active || loggedOn(workouts, now) || shownOn === today) return;
      shownOn = today;
      const description = `${day.label} isn't logged yet.`;
      // Phones have the bottom nav to morph; wider screens have none, so they get a toast.
      if (window.matchMedia("(width < 640px)").matches) window.dispatchEvent(new CustomEvent("form:workout-reminder", { detail: description }));
      else toast({ title: "Time to log your workout", description, durationMs: 10_000 });
    };
    // A failed check is retried on the next tick.
    const run = () => void check().catch(() => undefined);
    run();
    const timer = window.setInterval(run, 60_000);
    document.addEventListener("visibilitychange", run);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [user, dayForDate, onWorkoutPage]);

  return null;
}

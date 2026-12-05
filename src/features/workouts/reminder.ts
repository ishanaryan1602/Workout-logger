import { isSameDay, parseISO } from "date-fns";
import type { WorkoutSessionRecord } from "@/types";

/** Evening reminder window, 21:30 to 23:00 local time. */
export function inReminderWindow(now: Date): boolean {
  const minutes = now.getHours() * 60 + now.getMinutes();
  return minutes >= 21 * 60 + 30 && minutes <= 23 * 60;
}

export function loggedOn(workouts: WorkoutSessionRecord[], date: Date): boolean {
  return workouts.some((workout) => workout.status === "completed" && isSameDay(parseISO(workout.startedAt), date));
}

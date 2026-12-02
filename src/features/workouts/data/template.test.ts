import { describe, expect, it } from "vitest";
import { getProgramVersionForDate, getWorkoutTemplate, KELSO_SHRUGS_FINISHER, WORKOUT_TEMPLATE, nextWorkoutKey, prescribedSetTotal, upcomingScheduledWorkout } from "./template";

describe("PPL template", () => {
  it("matches the prescribed set totals", () => {
    expect(prescribedSetTotal("push-a")).toBe(13);
    expect(prescribedSetTotal("push-b")).toBe(13);
    expect(prescribedSetTotal("pull-a")).toBe(13);
    expect(prescribedSetTotal("pull-b")).toBe(13);
    expect(prescribedSetTotal("legs-a")).toBe(12);
    expect(prescribedSetTotal("legs-b")).toBe(12);
  });

  it("uses the same Push and Pull workouts on both days", () => {
    expect(WORKOUT_TEMPLATE["push-b"].exercises).toEqual(WORKOUT_TEMPLATE["push-a"].exercises);
    expect(WORKOUT_TEMPLATE["pull-b"].exercises).toEqual(WORKOUT_TEMPLATE["pull-a"].exercises);
  });

  it("uses the four user-facing workout labels", () => {
    expect(WORKOUT_TEMPLATE["push-a"].label).toBe("Push workout");
    expect(WORKOUT_TEMPLATE["pull-a"].label).toBe("Pull workout");
    expect(WORKOUT_TEMPLATE["legs-a"].label).toBe("Leg A workout");
    expect(WORKOUT_TEMPLATE["legs-b"].label).toBe("Leg B workout");
  });

  it("preserves exercise order and Kelso Shrugs finisher", () => {
    expect(WORKOUT_TEMPLATE["push-a"].exercises.map((e) => [e.name, e.sets])).toEqual([
      ["Incline Dumbbell Press", 2],
      ["Recline Biceps Curl", 3],
      ["Flat Machine Press", 2],
      ["Lateral Raise", 3],
      ["Cable Crunch", 3],
    ]);
    expect(WORKOUT_TEMPLATE["pull-a"].exercises.map((e) => [e.name, e.sets])).toEqual([
      ["Wide-Grip Lat Pulldown", 2],
      ["Lying-on-Bench Triceps Pushdown", 3],
      ["Chest-Supported Row", 2],
      ["Single-Arm Cable Row", 2],
      ["Reverse Pec Deck Fly", 2],
      ["Reverse Curl", 2],
    ]);
    expect(WORKOUT_TEMPLATE["pull-a"].exercises[2].finisher).toBe(KELSO_SHRUGS_FINISHER);
    expect(WORKOUT_TEMPLATE["legs-b"].exercises[1].name).toBe("Romanian Deadlift");
  });

  it("uses Monday's push workout on Sunday and keeps the weekday workout on its date", () => {
    const monday = new Date(2026, 10, 30, 12);
    expect(upcomingScheduledWorkout(new Date(2026, 10, 29, 12))).toEqual({
      dayKey: "push-a", date: monday, isToday: false,
    });
    expect(upcomingScheduledWorkout(monday)).toEqual({
      dayKey: "push-a", date: monday, isToday: true,
    });
  });

  it("cycles workout rotation from latest session", () => {
    expect(nextWorkoutKey([])).toBe("push-a");
    expect(nextWorkoutKey([{ dayKey: "push-a", startedAt: "2026-11-20T12:00:00Z" }], new Date(2026, 10, 25))).toBe("pull-a");
    expect(
      nextWorkoutKey([
        { dayKey: "legs-b", startedAt: "2026-11-22T12:00:00Z" },
        { dayKey: "push-a", startedAt: "2026-11-20T12:00:00Z" },
      ], new Date(2026, 10, 25))
    ).toBe("push-a");
  });

  it("starts Version 2 on 30 December without changing Version 1", () => {
    expect(getProgramVersionForDate("2026-11-29")).toBe(1);
    expect(getProgramVersionForDate("2026-11-30")).toBe(2);
    expect(getWorkoutTemplate(1)["legs-a"].exercises.map((exercise) => exercise.name)).toEqual([
      "DB Shoulder Press", "Leg Press", "Leg Curl", "Leg Extension", "DB Shrugs", "Cable Wrist Curl",
    ]);
    expect(getWorkoutTemplate(2)["legs-a"].exercises.map((exercise) => exercise.name)).toEqual([
      "DB Shoulder Press", "Leg Press", "Romanian Deadlift", "DB Shrugs", "Hip Adduction Machine",
    ]);
  });

  it("schedules Version 2 rest days and training days correctly", () => {
    expect(upcomingScheduledWorkout(new Date(2026, 10, 30, 12))).toMatchObject({ dayKey: "push-a", isToday: true });
    expect(upcomingScheduledWorkout(new Date(2026, 11, 3, 12))).toMatchObject({ dayKey: "push-b", isToday: false });
    expect(upcomingScheduledWorkout(new Date(2027, 0, 3, 12))).toMatchObject({ dayKey: "push-a", isToday: false });
    expect(nextWorkoutKey([{ dayKey: "legs-a", startedAt: "2026-12-02T12:00:00+05:30" }])).toBe("push-b");
  });
});

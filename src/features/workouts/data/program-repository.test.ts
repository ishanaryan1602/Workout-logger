import { describe, expect, it } from "vitest";
import { exerciseUnit, nextProgramDay, programDayForDate, type ProgramDay, type WorkoutProgram } from "./program-repository";

function day(dayKey: ProgramDay["dayKey"], weekdays: number[]): ProgramDay {
  return { dayKey, label: dayKey, weekday: weekdays[0], weekdays, isRestDay: false, sortOrder: weekdays[0], exercises: [] };
}

const v3: WorkoutProgram = {
  version: 3,
  name: "UL Hybrid",
  effectiveFrom: "2026-12-06",
  durationWeeks: 16,
  days: { "upper-a": day("upper-a", [1, 4]), "lower-a": day("lower-a", [2]), accessory: day("accessory", [6]) },
};

describe("programDayForDate", () => {
  it("runs one day on every weekday it is scheduled for", () => {
    expect(programDayForDate([v3], new Date(2026, 11, 7, 12))?.dayKey).toBe("upper-a"); // Monday
    expect(programDayForDate([v3], new Date(2026, 11, 10, 12))?.dayKey).toBe("upper-a"); // Thursday
    expect(programDayForDate([v3], new Date(2026, 11, 8, 12))?.dayKey).toBe("lower-a"); // Tuesday
  });

  it("returns nothing on rest days", () => {
    expect(programDayForDate([v3], new Date(2026, 11, 9, 12))).toBeUndefined(); // Wednesday
    expect(programDayForDate([v3], new Date(2026, 11, 13, 12))).toBeUndefined(); // Sunday
  });
});

describe("nextProgramDay", () => {
  const sunday = new Date(2026, 11, 6, 12);
  const monday = new Date(2026, 11, 7, 12);
  const done = (dayKey: string, startedAt: Date) => ({ dayKey, startedAt: startedAt.toISOString() });

  it("skips a day logged early and moves to the next scheduled one", () => {
    expect(nextProgramDay([v3], sunday)?.day.dayKey).toBe("upper-a");
    expect(nextProgramDay([v3], sunday, [done("upper-a", sunday)])?.day.dayKey).toBe("lower-a");
    expect(nextProgramDay([v3], monday, [done("upper-a", sunday)])?.day.dayKey).toBe("lower-a");
  });

  it("keeps today's day when it was logged today, or a full week ago", () => {
    expect(nextProgramDay([v3], monday, [done("upper-a", monday)])?.day.dayKey).toBe("upper-a");
    expect(nextProgramDay([v3], monday, [done("upper-a", new Date(2026, 11, 1, 12))])?.day.dayKey).toBe("upper-a");
  });
});

describe("exerciseUnit", () => {
  it("uses the newest program's unit, even for a session logged under an older version", () => {
    const row = (unit?: "kg" | "plates") => ({ id: "chest-supported-row", name: "Row", sets: 2, unit });
    const v2: WorkoutProgram = { ...v3, version: 2, days: { "pull-a": { ...day("pull-a", [2]), exercises: [row("kg")] } } };
    const v3Plates: WorkoutProgram = { ...v3, days: { "upper-a": { ...day("upper-a", [1]), exercises: [row("plates")] } } };
    expect(exerciseUnit([v2, v3Plates], "chest-supported-row")).toBe("plates");
    expect(exerciseUnit([v2, v3Plates], "unknown")).toBeUndefined();
  });
});

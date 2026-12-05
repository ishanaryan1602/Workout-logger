import { describe, expect, it } from "vitest";
import type { WorkoutSessionRecord } from "@/types";
import { inReminderWindow, loggedOn } from "./reminder";

const at = (hours: number, minutes: number) => new Date(2026, 11, 5, hours, minutes);

describe("workout reminder", () => {
  it("is only active from 21:30 to 23:00", () => {
    expect([at(21, 29), at(21, 30), at(23, 0), at(23, 1)].map(inReminderWindow)).toEqual([false, true, true, false]);
  });

  it("counts only a completed workout from that day", () => {
    const row = (status: string, startedAt: Date) => ({ status, startedAt: startedAt.toISOString() }) as WorkoutSessionRecord;
    expect(loggedOn([row("completed", at(7, 0))], at(22, 0))).toBe(true);
    expect(loggedOn([row("draft", at(7, 0)), row("completed", new Date(2026, 11, 4, 22))], at(22, 0))).toBe(false);
  });
});

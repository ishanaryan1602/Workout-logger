import { describe, expect, it } from "vitest";
import { buildBackupCsv, buildBackupJson } from "./export-restore";

describe("client-side backup serializers", () => {
  it("builds CSV rows for measurements and workouts", () => {
    const csv = buildBackupCsv(
      [
        {
          id: "m1",
          measuredAt: "2026-11-29T12:00:00.000Z",
          bodyWeightKg: 76.5,
          waistCm: 79,
          chestCm: 105,
        },
      ],
      [
        {
          id: "w1",
          dayKey: "push-a",
          templateVersion: 1,
          startedAt: "2026-11-29T12:00:00.000Z",
          status: "completed",
          exercises: [],
        },
      ]
    );

    const lines = csv.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe("type,date,dayKey,bodyWeightKg,waistCm,chestCm,notes");
    expect(lines[1]).toContain("measurement,2026-11-29T12:00:00.000Z,,76.5,79,105");
    expect(lines[2]).toContain("workout,2026-11-29T12:00:00.000Z,push-a");
  });

  it("builds parseable JSON backup payloads", () => {
    const parsed = JSON.parse(buildBackupJson([], [])) as {
      exportedAt: string;
      measurements: unknown[];
      workouts: unknown[];
    };
    expect(typeof parsed.exportedAt).toBe("string");
    expect(parsed.measurements).toEqual([]);
    expect(parsed.workouts).toEqual([]);
  });
});

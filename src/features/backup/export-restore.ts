import { z } from "zod";
import { deleteMeasurement, listMeasurements, upsertMeasurement } from "@/features/measurements/repository";
import { createWorkout, deleteWorkout, listWorkouts } from "@/features/workouts/repository";
import { measurementSchema, workoutSessionSchema } from "@/features/workouts/schemas";
import type { MeasurementRecord, WorkoutSessionRecord } from "@/types";

export function buildBackupJson(
  measurements: MeasurementRecord[],
  workouts: WorkoutSessionRecord[]
): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      measurements,
      workouts,
    },
    null,
    2
  );
}

export function buildBackupCsv(
  measurements: MeasurementRecord[],
  workouts: WorkoutSessionRecord[]
): string {
  const rows = [
    "type,date,dayKey,bodyWeightKg,waistCm,chestCm,notes",
    ...measurements.map(
      (m) =>
        `measurement,${m.measuredAt},,${m.bodyWeightKg ?? ""},${m.waistCm ?? ""},${m.chestCm ?? ""},${JSON.stringify(m.notes ?? "")}`
    ),
    ...workouts.map(
      (w) => `workout,${w.startedAt},${w.dayKey},,,,${JSON.stringify(w.notes ?? "")}`
    ),
  ];
  return rows.join("\n");
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function downloadBackup(format: "json" | "csv"): Promise<void> {
  const [measurements, workouts] = await Promise.all([listMeasurements(), listWorkouts()]);
  if (format === "csv") {
    triggerDownload("form-export.csv", buildBackupCsv(measurements, workouts), "text/csv;charset=utf-8");
    return;
  }
  triggerDownload(
    "form-export.json",
    buildBackupJson(measurements, workouts),
    "application/json;charset=utf-8"
  );
}

const restorePayloadSchema = z.object({
  measurements: z.array(measurementSchema).default([]),
  workouts: z.array(workoutSessionSchema).default([]),
});

export async function restoreBackupJson(
  rawJson: string
): Promise<{ measurements: number; workouts: number }> {
  const parsedJson = JSON.parse(rawJson) as unknown;
  const data = restorePayloadSchema.parse(parsedJson);

  let measurementCount = 0;
  for (const item of data.measurements) {
    await upsertMeasurement({
      ...item,
      measuredAt: item.measuredAt.toISOString(),
    });
    measurementCount += 1;
  }

  let workoutCount = 0;
  for (const workout of data.workouts) {
    await createWorkout({
      dayKey: workout.dayKey,
      startedAt: workout.startedAt.toISOString(),
      completedAt: workout.completedAt?.toISOString(),
      notes: workout.notes,
      exercises: workout.exercises,
    });
    workoutCount += 1;
  }

  return { measurements: measurementCount, workouts: workoutCount };
}

export async function deleteAllBackupData(): Promise<{ measurements: number; workouts: number }> {
  const [measurements, workouts] = await Promise.all([listMeasurements(), listWorkouts()]);
  await Promise.all([
    ...measurements.map((item) => deleteMeasurement(item.id)),
    ...workouts.map((item) => deleteWorkout(item.id)),
  ]);
  return { measurements: measurements.length, workouts: workouts.length };
}

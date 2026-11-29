import { describe, expect, it } from "vitest";
import { mapMeasurementRowToRecord } from "@/features/measurements/repository";
import { isCompletedSetEntry } from "@/features/workouts/schemas";
import { mapSessionRowToRecord } from "@/features/workouts/repository";

describe("Supabase repository row mappers", () => {
  it("groups workout_sets by exercise in template order and sorts sets by set_number", () => {
    const record = mapSessionRowToRecord({
      id: "sess-1",
      day_key: "push-a",
      template_version: 1,
      started_at: "2026-11-29T12:00:00.000Z",
      completed_at: null,
      status: "completed",
      notes: null,
      workout_sets: [
        {
          exercise_id: "lateral-raise",
          exercise_name: "Lateral Raise",
          prescribed_sets: 3,
          set_number: 2,
          weight: 0,
          repetitions: 0,
          actual_rir: null,
          completed: true,
        },
        {
          exercise_id: "lateral-raise",
          exercise_name: "Lateral Raise",
          prescribed_sets: 3,
          set_number: 1,
          weight: "14.00",
          repetitions: 12,
          actual_rir: "1.0",
          completed: true,
        },
        {
          exercise_id: "incline-db-press",
          exercise_name: "Incline Dumbbell Press",
          prescribed_sets: 2,
          set_number: 2,
          weight: 35,
          repetitions: 8,
          actual_rir: 0,
          completed: true,
        },
        {
          exercise_id: "incline-db-press",
          exercise_name: "Incline Dumbbell Press",
          prescribed_sets: 2,
          set_number: 1,
          weight: 35,
          repetitions: 9,
          actual_rir: null,
          completed: true,
        },
      ],
    });

    expect(record.id).toBe("sess-1");
    expect(record.exercises.map((e) => e.exerciseId)).toEqual([
      "incline-db-press",
      "lateral-raise",
    ]);
    expect(record.exercises[0].sets).toEqual([
      { setNumber: 1, weight: 35, repetitions: 9, actualRIR: undefined, completed: true },
      { setNumber: 2, weight: 35, repetitions: 8, actualRIR: 0, completed: true },
    ]);
    expect(record.exercises[1].sets[0].actualRIR).toBe(1);
    expect(record.exercises[1].sets[1].completed).toBe(false);
  });

  it("counts only filled workout sets and accepts bodyweight sets", () => {
    expect(isCompletedSetEntry({ weight: "", reps: "" })).toBe(false);
    expect(isCompletedSetEntry({ weight: "77", reps: "0" })).toBe(false);
    expect(isCompletedSetEntry({ weight: "", reps: "10" })).toBe(false);
    expect(isCompletedSetEntry({ weight: "0", reps: "10" })).toBe(true);
  });

  it("maps measurement numeric columns and nulls cleanly", () => {
    const record = mapMeasurementRowToRecord({
      id: "meas-1",
      measured_at: "2026-11-29T12:00:00.000Z",
      body_weight_kg: "76.40",
      left_arm_cm: null,
      right_arm_cm: 38.6,
      chest_cm: "105.00",
      waist_cm: null,
      shoulders_cm: null,
      left_thigh_cm: null,
      right_thigh_cm: null,
      notes: null,
    });

    expect(record).toEqual({
      id: "meas-1",
      measuredAt: "2026-11-29T12:00:00.000Z",
      bodyWeightKg: 76.4,
      leftArmCm: undefined,
      rightArmCm: 38.6,
      chestCm: 105,
      waistCm: undefined,
      shouldersCm: undefined,
      leftThighCm: undefined,
      rightThighCm: undefined,
      notes: undefined,
    });
  });
});

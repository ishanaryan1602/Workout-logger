// Days of program versions 1 and 2 (static fallback templates only cover these).
export type LegacyDayKey = "push-a" | "pull-a" | "legs-a" | "push-b" | "pull-b" | "legs-b";
export type DayKey = LegacyDayKey | "upper-a" | "lower-a" | "upper-b" | "lower-b" | "accessory";
export type Status = "positive" | "neutral" | "caution" | "negative";

export type LoggedSet = {
  setNumber: number;
  weight: number;
  repetitions: number;
  actualRIR?: number;
  completed: boolean;
};

export type LoggedExercise = {
  exerciseId: string;
  exerciseName: string;
  prescribedSets: number;
  sets: LoggedSet[];
};

export type WorkoutSessionRecord = {
  id: string;
  dayKey: DayKey;
  templateVersion: number;
  startedAt: string;
  completedAt?: string;
  status: string;
  notes?: string;
  exercises: LoggedExercise[];
};

export type MeasurementRecord = {
  id: string;
  measuredAt: string;
  bodyWeightKg?: number;
  leftArmCm?: number;
  rightArmCm?: number;
  chestCm?: number;
  waistCm?: number;
  shouldersCm?: number;
  leftThighCm?: number;
  rightThighCm?: number;
  notes?: string;
};

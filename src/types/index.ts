// Users name their own program days, so a day key is any slug.
export type DayKey = string;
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

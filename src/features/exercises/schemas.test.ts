import { describe, expect, it } from "vitest";
import { normalizeRepdbExercise, repdbDatasetSchema } from "./schemas";

describe("repdb exercise schema normalization", () => {
  it("normalizes RepDB fields and excludes images, tips, and instructions", () => {
    const row = normalizeRepdbExercise({
      id: "db-bench-press",
      name_en: "Dumbbell Bench Press",
      description_en: "A compound chest exercise using dumbbells.",
      body_part: "chest",
      category: "strength",
      difficulty: "intermediate",
      mechanic: "compound",
      force_type: "push",
      equipment: "Dumbbell, Bench",
      met: 5,
      primary_muscles: ["pectoralis major", "triceps brachii"],
      secondary_muscles: ["serratus anterior"],
    });

    expect(row).toEqual({
      id: "db-bench-press",
      name: "Dumbbell Bench Press",
      description: "A compound chest exercise using dumbbells.",
      body_part: "chest",
      category: "strength",
      difficulty: "intermediate",
      mechanic: "compound",
      force: "push",
      equipment: ["Dumbbell", "Bench"],
      met: 5,
      primary_muscles: ["pectoralis major", "triceps brachii"],
      secondary_muscles: ["serratus anterior"],
    });
  });

  it("handles null and missing optional fields cleanly", () => {
    const dataset = repdbDatasetSchema.parse({
      exercises: [
        {
          id: "plank",
          name_en: "Plank",
          description_en: null,
          body_part: "core",
          category: null,
          difficulty: "beginner",
          mechanic: "isolation",
          force: "static",
          equipment: null,
          met: null,
          primary_muscles: ["rectus abdominis"],
          secondary_muscles: [],
        },
      ],
    });

    const row = normalizeRepdbExercise(dataset.exercises[0]);
    expect(row.equipment).toEqual([]);
    expect(row.met).toBeNull();
    expect(row.force).toBe("static");
  });
});

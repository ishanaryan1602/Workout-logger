import { describe, expect, it } from "vitest";
import { muscleHighlightsForExercises, muscleSetBreakdown } from "./muscles";
import { WORKOUT_TEMPLATE } from "./template";

const ids = (exercise: string) =>
  muscleHighlightsForExercises([{ id: exercise }]).map((target) => target.id ?? target.group);

describe("exercise muscle targets", () => {
  it("keeps pressing and lateral-raise work on front/side delts", () => {
    expect(ids("lateral-raise")).toEqual(["deltoids"]);
    expect(ids("db-shoulder-press")).toEqual(["deltoids", "triceps"]);
    expect(ids("incline-db-press")).toEqual(["chest", "deltoids", "triceps"]);
    expect(ids("recline-biceps-curl")).toEqual(["biceps"]);
  });

  it("uses rear delts for rowing and reverse-fly work", () => {
    expect(ids("chest-supported-row")).toEqual(["upper_back", "lats", "deltoids_back", "biceps"]);
    expect(ids("single-arm-cable-row")).toEqual(["lats", "upper_back", "biceps"]);
    expect(ids("reverse-pec-deck")).toEqual(["deltoids_back", "upper_back"]);
    expect(ids("lying-triceps-pushdown")).toEqual(["triceps"]);
  });

  it("keeps lower-body and arm isolation targets specific", () => {
    expect(ids("leg-press")).toEqual(["quads", "glutes"]);
    expect(ids("leg-curl")).toEqual(["hamstrings"]);
    expect(ids("cable-wrist-curl")).toEqual(["forearms"]);
    expect(ids("db-shrugs")).toEqual(["upper_back"]);
  });

  it("aggregates set breakdown across workout days without dropping sets", () => {
    expect(muscleSetBreakdown(WORKOUT_TEMPLATE["push-a"].exercises)).toEqual([
      { key: "chest", label: "Chest", targetSets: 4, completedSets: 0 },
      { key: "biceps", label: "Biceps", targetSets: 3, completedSets: 0 },
      { key: "shoulders", label: "Shoulders", targetSets: 3, completedSets: 0 },
      { key: "abs", label: "Abs", targetSets: 3, completedSets: 0 },
    ]);

    expect(muscleSetBreakdown(WORKOUT_TEMPLATE["pull-a"].exercises)).toEqual([
      { key: "back", label: "Back", targetSets: 6, completedSets: 0 },
      { key: "triceps", label: "Triceps", targetSets: 3, completedSets: 0 },
      { key: "shoulders", label: "Shoulders", targetSets: 2, completedSets: 0 },
      { key: "biceps", label: "Biceps", targetSets: 2, completedSets: 0 },
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { formatCatalogLabel, muscleSetBreakdown } from "./muscles";

describe("muscleSetBreakdown", () => {
  it("groups sets by the catalog body part and skips exercises without one", () => {
    expect(
      muscleSetBreakdown([
        { sets: 2, completedSets: 1, catalog: { body_part: "chest" } },
        { sets: 2, catalog: { body_part: "upper_arms" } },
        { sets: 2, completedSets: 2, catalog: { body_part: "Chest " } },
        { sets: 3, catalog: { body_part: null } },
        { sets: 3 },
      ])
    ).toEqual([
      { key: "chest", label: "Chest", targetSets: 4, completedSets: 3 },
      { key: "upper_arms", label: "Upper arms", targetSets: 2, completedSets: 0 },
    ]);
  });

  it("formats database values for display", () => {
    expect(formatCatalogLabel("upper_legs")).toBe("Upper legs");
    expect(formatCatalogLabel("lateral_deltoids")).toBe("Lateral deltoids");
  });
});

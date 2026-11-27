import { describe, expect, it } from "vitest";
import { computePressScale, normalizeComputedScale } from "./click-press";

describe("click-press scale helpers", () => {
  it("keeps press scale proportional to element dimensions without extreme shrinking", () => {
    expect(computePressScale(32, 32)).toBe(0.935);
    expect(computePressScale(120, 40)).toBe(0.95);
    expect(computePressScale(350, 190)).toBe(0.983);
    expect(computePressScale(720, 60)).toBe(0.985);
  });

  it("normalizes computed CSS scale values cleanly", () => {
    expect(normalizeComputedScale("none")).toBe("1");
    expect(normalizeComputedScale("")).toBe("1");
    expect(normalizeComputedScale(null)).toBe("1");
    expect(normalizeComputedScale("0.95")).toBe("0.95");
    expect(normalizeComputedScale("0.96 0.96")).toBe("0.96");
  });
});

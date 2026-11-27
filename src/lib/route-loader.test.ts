import { describe, expect, it } from "vitest";
import { isNavigableUrl } from "./route-loader";

describe("route-loader URL filtering", () => {
  it("accepts internal page routes with different path or query", () => {
    expect(isNavigableUrl("/training", "http://localhost:3000/")).toBe(true);
    expect(isNavigableUrl("/training?section=workouts", "http://localhost:3000/training")).toBe(true);
    expect(isNavigableUrl("/workouts/push-a", "http://localhost:3000/training")).toBe(true);
  });

  it("ignores downloads, API exports, external links, new tabs, and same-URL clicks", () => {
    expect(isNavigableUrl("/api/export", "http://localhost:3000/settings")).toBe(false);
    expect(isNavigableUrl("/api/export?format=csv", "http://localhost:3000/settings")).toBe(false);
    expect(isNavigableUrl("https://example.com", "http://localhost:3000/")).toBe(false);
    expect(isNavigableUrl("/training", "http://localhost:3000/", "_blank")).toBe(false);
    expect(isNavigableUrl("/training", "http://localhost:3000/", "", true)).toBe(false);
    expect(isNavigableUrl("/training#section", "http://localhost:3000/training")).toBe(false);
    expect(isNavigableUrl("/settings", "http://localhost:3000/settings")).toBe(false);
    expect(isNavigableUrl(null, "http://localhost:3000/")).toBe(false);
  });
});

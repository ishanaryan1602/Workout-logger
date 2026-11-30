import { describe, expect, it } from "vitest";
import { retryDelay } from "@/lib/sync-engine";
import { getSyncState, setSyncState } from "@/lib/sync-state";

describe("sync engine policy", () => {
  it("uses bounded exponential retry delays", () => {
    expect(retryDelay(0)).toBe(1_000);
    expect(retryDelay(1)).toBe(2_000);
    expect(retryDelay(5)).toBe(32_000);
    expect(retryDelay(99)).toBe(3_600_000);
  });

  it("keeps synchronization state scoped to a user", () => {
    setSyncState("user-a", "failed");
    setSyncState("user-b", "syncing");
    expect(getSyncState("user-a")).toBe("failed");
    expect(getSyncState("user-b")).toBe("syncing");
    expect(getSyncState("user-c")).toBe("idle");
  });
});

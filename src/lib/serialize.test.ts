import { describe, expect, it } from "vitest";
import { serialize } from "@/lib/serialize";

describe("serialize", () => {
  it("never overlaps calls and keeps going after a failure", async () => {
    const log: string[] = [];
    const run = serialize(async (name: string) => {
      log.push(`start ${name}`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      log.push(`end ${name}`);
      if (name === "a") throw new Error("boom");
    });
    const first = run("a").catch(() => "failed");
    await Promise.all([first, run("b")]);
    expect(log).toEqual(["start a", "end a", "start b", "end b"]);
  });
});

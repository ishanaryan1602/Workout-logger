import { describe, expect, it } from "vitest";
import { isAtScrollEnd } from "@/lib/scroll-end";

describe("scroll end", () => {
  it("is false while any container still has content below", () => {
    const page = { scrollHeight: 900, clientHeight: 900, scrollTop: 0 };
    const pane = { scrollHeight: 1500, clientHeight: 800, scrollTop: 0 };
    expect(isAtScrollEnd([page])).toBe(true);
    expect(isAtScrollEnd([page, pane])).toBe(false);
    expect(isAtScrollEnd([page, { ...pane, scrollTop: 690 }])).toBe(true);
  });
});

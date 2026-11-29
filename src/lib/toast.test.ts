import { describe, expect, it } from "vitest";
import { dismissToast, getToastsSnapshot, subscribeToasts, toast } from "./toast";

describe("toast store", () => {
  it("enqueues success and error toasts and notifies subscribers", () => {
    let notifications = 0;
    const unsubscribe = subscribeToasts(() => {
      notifications += 1;
    });

    const firstId = toast.success("Workout saved", "Logged to workout history.");
    const secondId = toast.error("Workout not saved", "Try again.");

    const snapshot = getToastsSnapshot();
    expect(snapshot.some((item) => item.id === firstId && item.variant === "success")).toBe(true);
    expect(snapshot.some((item) => item.id === secondId && item.variant === "error")).toBe(true);
    expect(notifications).toBe(2);

    dismissToast(firstId);
    dismissToast(secondId);
    expect(getToastsSnapshot().length).toBe(0);
    unsubscribe();
  });

  it("caps the active queue at 3 toasts", () => {
    const ids = [
      toast.success("One"),
      toast.success("Two"),
      toast.success("Three"),
      toast.error("Four"),
    ];

    const snapshot = getToastsSnapshot();
    expect(snapshot).toHaveLength(3);
    expect(snapshot.map((item) => item.title)).toEqual(["Two", "Three", "Four"]);

    for (const id of ids) dismissToast(id);
  });
});

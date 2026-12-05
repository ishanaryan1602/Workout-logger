import { describe, expect, it } from "vitest";
import { visit } from "@/lib/page-trail";

const home = { href: "/", title: "Dashboard" };
const history = { href: "/training?section=workout-history", title: "Workout history" };
const detail = { href: "/workouts/push/history/1", title: "Push" };

describe("page trail", () => {
  it("adds new pages, pops on return and retitles the current page", () => {
    const trail = [home, history, detail].reduce(visit, [] as (typeof home)[]);
    expect(trail).toEqual([home, history, detail]);
    expect(visit(trail, history)).toEqual([home, history]);
    expect(visit(trail, { ...detail, title: "Push A" }).map((page) => page.title)).toEqual(["Dashboard", "Workout history", "Push A"]);
  });
});

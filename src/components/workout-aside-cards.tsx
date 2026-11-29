"use client";

import { Badge, Card } from "@/components/ui";
import type { MuscleSetBreakdownItem } from "@/features/workouts/data/muscles";

/** Summary card displaying completed sets against the workout's prescribed total. */
export function WorkoutCompletionCard({
  completedSets,
  targetSets,
}: {
  completedSets: number;
  targetSets: number;
}) {
  const percent = targetSets ? Math.round((completedSets / targetSets) * 100) : 0;
  const isComplete = targetSets > 0 && completedSets >= targetSets;

  return (
    <Card className="p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Workout completion</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight">
            {completedSets}{" "}
            <span className="text-base font-normal text-muted">/ {targetSets} sets</span>
          </h2>
        </div>
        <Badge tone={isComplete ? "positive" : "neutral"}>{percent}%</Badge>
      </div>
      <div className="mt-6 h-2 overflow-hidden rounded-full bg-purple/10">
        <div
          className="h-full rounded-full bg-purple transition-all"
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
      <p className="mt-3 text-xs text-muted">
        {isComplete
          ? "All prescribed sets completed."
          : `${Math.max(0, targetSets - completedSets)} sets remaining against the target.`}
      </p>
    </Card>
  );
}

/** Summary card showing how prescribed and logged sets distribute across muscle groups. */
export function MuscleSetBreakdownCard({
  items,
}: {
  items: MuscleSetBreakdownItem[];
}) {
  const loggedSets = items.reduce((total, item) => total + item.completedSets, 0);
  const maxTargetSets = Math.max(...items.map((item) => item.targetSets), 1);

  return (
    <Card className="p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Set breakdown</p>
          <h2 className="mt-2 text-lg font-medium tracking-tight text-ink">By muscle group</h2>
        </div>
        <Badge>{loggedSets} logged</Badge>
      </div>
      <div className="mt-5 space-y-3.5">
        {items.map((item) => {
          const trackPercent = (item.targetSets / maxTargetSets) * 100;
          const fillPercent = item.targetSets
            ? Math.round((item.completedSets / item.targetSets) * 100)
            : 0;
          return (
            <div
              key={item.key}
              className="space-y-1.5"
              title={`${item.label}: ${item.completedSets} of ${item.targetSets} ${item.targetSets === 1 ? "set" : "sets"}`}
              aria-label={`${item.label}: ${item.completedSets} of ${item.targetSets} ${item.targetSets === 1 ? "set" : "sets"}`}
            >
              <p className="text-sm font-medium text-ink">{item.label}</p>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-purple/15"
                style={{ width: `${trackPercent}%` }}
              >
                <div
                  className="h-full rounded-full bg-purple transition-all"
                  style={{ width: `${Math.min(100, fillPercent)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

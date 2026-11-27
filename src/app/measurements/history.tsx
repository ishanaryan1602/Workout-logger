"use client";

import { useCallback } from "react";
import { HistoryTimeline } from "@/components/history-timeline";

type Measurement = {
  _id: string;
  measuredAt: string;
  bodyWeightKg?: number;
  leftArmCm?: number;
  rightArmCm?: number;
  chestCm?: number;
  waistCm?: number;
  shouldersCm?: number;
  leftThighCm?: number;
  rightThighCm?: number;
};

function paired(left: number | undefined, right: number | undefined, unit: string) {
  return left == null && right == null ? undefined : `${left ?? "—"}/${right ?? "—"} ${unit}`;
}

function summarizeMeasurement(item: Measurement) {
  return [
    item.bodyWeightKg != null ? `Body weight ${item.bodyWeightKg} kg` : undefined,
    item.waistCm != null ? `Waist ${item.waistCm} cm` : undefined,
    item.chestCm != null ? `Chest ${item.chestCm} cm` : undefined,
    item.shouldersCm != null ? `Shoulders ${item.shouldersCm} cm` : undefined,
    paired(item.leftArmCm, item.rightArmCm, "cm")
      ? `Arms ${paired(item.leftArmCm, item.rightArmCm, "cm")}`
      : undefined,
    paired(item.leftThighCm, item.rightThighCm, "cm")
      ? `Thighs ${paired(item.leftThighCm, item.rightThighCm, "cm")}`
      : undefined,
  ]
    .filter((value): value is string => Boolean(value))
    .join("  ·  ");
}

export function MeasurementHistory({ refreshKey = 0 }: { refreshKey?: number }) {
  const getDate = useCallback((item: Measurement) => item.measuredAt, []);
  const getSummary = useCallback((item: Measurement) => summarizeMeasurement(item), []);
  const getAction = useCallback(
    (item: Measurement) => ({
      label: "Edit",
      href: `/measurements?date=${item.measuredAt.slice(0, 10)}`,
    }),
    []
  );

  return (
    <HistoryTimeline<Measurement>
      title="Measurement history"
      ctaLabel="Log measurement"
      ctaHref="/measurements"
      emptyMessage="No measurements yet. Your saved check-ins will appear here."
      apiPath="/api/measurements"
      deleteConfirmMessage="Delete this measurement?"
      monthNavAriaLabel="History months"
      refreshKey={refreshKey}
      getDate={getDate}
      getSummary={getSummary}
      getAction={getAction}
    />
  );
}

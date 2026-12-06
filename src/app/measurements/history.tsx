"use client";

import { useCallback, useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { HistoryTimeline } from "@/components/history-timeline";
import { deleteMeasurement, listMeasurements, MEASUREMENTS_REFRESHED_EVENT } from "@/features/measurements/repository";
import type { MeasurementRecord } from "@/types";

function paired(left: number | undefined, right: number | undefined, unit: string) {
  return left == null && right == null ? undefined : `${left ?? "—"}/${right ?? "—"} ${unit}`;
}

function summarizeMeasurement(item: MeasurementRecord) {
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

export function MeasurementHistory({ refreshKey = 0, onViewCalendar }: { refreshKey?: number; onViewCalendar: () => void }) {
  const [serverRefreshes, setServerRefreshes] = useState(0);
  useEffect(() => {
    const bump = () => setServerRefreshes((count) => count + 1);
    window.addEventListener(MEASUREMENTS_REFRESHED_EVENT, bump);
    return () => window.removeEventListener(MEASUREMENTS_REFRESHED_EVENT, bump);
  }, []);
  const getDate = useCallback((item: MeasurementRecord) => item.measuredAt, []);
  const getSummary = useCallback((item: MeasurementRecord) => summarizeMeasurement(item), []);
  const getMobileTitle = useCallback(
    (item: MeasurementRecord) => format(parseISO(item.measuredAt), "d MMMM"),
    []
  );
  const getMobileCollapsedMeta = useCallback(
    (item: MeasurementRecord) => (item.bodyWeightKg != null ? `${item.bodyWeightKg} kg` : "Check-in"),
    []
  );
  const getMobileMeta = useCallback((item: MeasurementRecord) => summarizeMeasurement(item), []);
  const getMobileDescription = useCallback(
    (item: MeasurementRecord) => format(parseISO(item.measuredAt), "EEEE, d MMMM yyyy"),
    []
  );
  const getViewHref = useCallback(
    (item: MeasurementRecord) => `/measurements?view=${encodeURIComponent(item.id)}`,
    []
  );
  const getAction = useCallback(
    (item: MeasurementRecord) => ({
      label: "Edit",
      href: `/measurements?date=${item.measuredAt.slice(0, 10)}`,
    }),
    []
  );

  return (
    <HistoryTimeline<MeasurementRecord>
      title="Measurement history"
      onViewCalendar={onViewCalendar}
      ctaLabel="Log measurement"
      ctaHref="/measurements"
      emptyTitle="No measurements yet"
      emptyMessage="Log your first measurement to start tracking your progress."
      emptyDesktopMessage="No measurements yet. Your saved check-ins will appear here."
      loadItems={listMeasurements}
      deleteItem={deleteMeasurement}
      deleteConfirmMessage="Delete this measurement?"
      monthNavAriaLabel="History months"
      itemIcon="measurement"
      refreshKey={refreshKey + serverRefreshes}
      getDate={getDate}
      getSummary={getSummary}
      getMobileTitle={getMobileTitle}
      getMobileCollapsedMeta={getMobileCollapsedMeta}
      getMobileMeta={getMobileMeta}
      getMobileDescription={getMobileDescription}
      getAction={getAction}
      getViewHref={getViewHref}
    />
  );
}

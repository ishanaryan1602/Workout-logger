"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { format, isValid, parseISO } from "date-fns";
import { MeasurementForm } from "./measurement-form";
import { DetailLayout } from "@/components/detail-layout";
import { MeasurementSequence } from "./measurement-sequence";
import { listMeasurements } from "@/features/measurements/repository";
import { notifyRouteNavigation } from "@/lib/route-loader";
import type { MeasurementRecord } from "@/types";

export default function Measurements() {
  return (
    <Suspense fallback={<div data-route-loading="true" />}>
      <MeasurementPage />
    </Suspense>
  );
}

function MeasurementPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const viewId = searchParams.get("view");
  const requestedDate = searchParams.get("date");
  const [items, setItems] = useState<MeasurementRecord[]>([]);
  const [today] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const viewedMeasurement = viewId ? items.find((item) => item.id === viewId) : undefined;
  const selectedDate = viewedMeasurement?.measuredAt.slice(0, 10) ?? requestedDate;
  const parsedDate = selectedDate ? parseISO(selectedDate) : today;
  const date = isValid(parsedDate) ? parsedDate : today;
  const dateKey = format(date, "yyyy-MM-dd");
  const existing = viewId
    ? viewedMeasurement
    : items.find((item) => item.measuredAt.slice(0, 10) === dateKey);

  function load() {
    setLoading(true);
    listMeasurements()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }
  useEffect(() => {
    load();
  }, []);

  if (viewId && loading) {
    return (
      <p data-mobile-route-loading="true" className="hidden text-sm text-muted sm:block">
        Loading measurement…
      </p>
    );
  }
  if (viewId && !existing) {
    return <p className="text-sm text-muted">Measurement not found.</p>;
  }

  return (
    <DetailLayout
      backHref="/training"
      backLabel="Training"
      breadcrumbSection="Measurement"
      breadcrumbSectionHref="/training?section=measurement-history"
      currentLabel="Measurements"
      description="Record body weight and circumference check-ins for your current physique log."
      breadcrumbTail={format(date, "d MMM yyyy")}
      scrollable
      sidebar={<MeasurementSequence />}
    >
      {loading && <span data-mobile-route-loading="true" hidden />}
      <div className={loading ? "contents max-sm:hidden" : "contents"}>
        <MeasurementForm
          key={`${dateKey}-${existing?.id ?? "new"}`}
          date={date}
          existing={existing}
          readOnly={Boolean(viewId)}
          onSaved={() => {
            notifyRouteNavigation();
            router.push("/training?section=measurement-history");
          }}
        />
      </div>
    </DetailLayout>
  );
}

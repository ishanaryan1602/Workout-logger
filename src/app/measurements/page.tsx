"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { format, isValid, parseISO } from "date-fns";
import { MeasurementForm } from "./measurement-form";
import { DetailLayout } from "@/components/detail-layout";
import { MeasurementSequence } from "./measurement-sequence";
import { deleteMeasurement, listMeasurements } from "@/features/measurements/repository";
import { notifyRouteNavigation } from "@/lib/route-loader";
import type { MeasurementRecord } from "@/types";

const HISTORY_HREF = "/training?section=measurement-history";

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
  // null = default mode: view for ?view=, edit for an existing date opened via ?date=.
  const [editingOverride, setEditingOverride] = useState<boolean | null>(null);
  const [draftDate, setDraftDate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const viewedMeasurement = viewId ? items.find((item) => item.id === viewId) : undefined;
  const selectedDate = viewedMeasurement?.measuredAt.slice(0, 10) ?? requestedDate;
  const parsedDate = selectedDate ? parseISO(selectedDate) : today;
  const date = isValid(parsedDate) ? parsedDate : today;
  const dateKey = format(date, "yyyy-MM-dd");
  const existing = viewId
    ? viewedMeasurement
    : items.find((item) => item.measuredAt.slice(0, 10) === dateKey);
  // Most recent check-in before this date, used to prefill a new entry.
  const previous = existing
    ? undefined
    : items
        .filter((item) => item.measuredAt.slice(0, 10) < dateKey)
        .sort((a, b) => b.measuredAt.localeCompare(a.measuredAt))[0];

  // A saved measurement behaves like a saved session: view it, or edit it in place.
  // Opening an existing date directly (?date=) lands straight in edit mode.
  const isRecord = Boolean(existing);
  const isEditing = isRecord && (editingOverride ?? !viewId);
  const readOnly = isRecord && !isEditing;
  const draft = isEditing && draftDate ? parseISO(draftDate) : null;
  const formDate = draft && isValid(draft) ? draft : date;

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

  function goToHistory() {
    notifyRouteNavigation();
    router.push(HISTORY_HREF);
  }

  function startEditing() {
    setDraftDate(null);
    setEditingOverride(true);
  }

  // Wire the mobile nav's record menu (Edit / Delete / Change date / Update / Cancel edit).
  useEffect(() => {
    const publish = () =>
      window.dispatchEvent(
        new CustomEvent("form:measurement-record-mode", { detail: { record: isRecord && !loading, editing: isEditing } })
      );
    const act = (event: Event) => {
      const action = (event as CustomEvent<string>).detail;
      if (action === "Change date" && (isEditing || !existing)) {
        window.dispatchEvent(new CustomEvent("form:open-record-date", { detail: { date: format(formDate, "yyyy-MM-dd") } }));
      }
      if (!existing || busy) return;
      if (action === "Delete") {
        setBusy(true);
        void deleteMeasurement(existing.id)
          .then(() => {
            window.dispatchEvent(new CustomEvent("form:workout-delete-result", { detail: { success: true } }));
            goToHistory();
          })
          .catch(() => {
            setBusy(false);
            window.dispatchEvent(new CustomEvent("form:workout-delete-result", { detail: { success: false } }));
          });
        return;
      }
      if (action === "Back") goToHistory();
      if (action === "Edit measurement") startEditing();
      if (action === "Update measurement") {
        document.querySelector<HTMLFormElement>("[data-measurement-log-form]")?.requestSubmit();
      }
      if (action === "Cancel edit") {
        // Leave edit mode without saving and return to viewing the saved entry.
        setDraftDate(null);
        setEditingOverride(false);
      }
    };
    const setDate = (event: Event) => {
      const next = (event as CustomEvent<string>).detail;
      if (!next || next > format(new Date(), "yyyy-MM-dd")) return;
      if (isEditing) setDraftDate(next);
      else if (!existing) router.replace(`/measurements?date=${next}`);
    };
    window.addEventListener("form:request-measurement-record-mode", publish);
    window.addEventListener("form:measurement-record-action", act);
    window.addEventListener("form:set-record-date", setDate);
    publish();
    return () => {
      window.removeEventListener("form:request-measurement-record-mode", publish);
      window.removeEventListener("form:measurement-record-action", act);
      window.removeEventListener("form:set-record-date", setDate);
    };
  });
  useEffect(
    () => () => {
      window.dispatchEvent(new CustomEvent("form:measurement-record-mode", { detail: { record: false, editing: false } }));
    },
    []
  );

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

  const logging = !isRecord && !loading;

  return (
    <DetailLayout
      backHref={logging ? "/" : "/training"}
      backLabel={logging ? "Dashboard" : "Training"}
      breadcrumbSection={logging ? undefined : "Measurement history"}
      breadcrumbSectionHref={logging ? undefined : HISTORY_HREF}
      currentLabel={logging ? "Log measurement" : "Measurements"}
      description="Record body weight and circumference check-ins for your current physique log."
      breadcrumbTail={format(formDate, "d MMM yyyy")}
      scrollable
      sidebar={<MeasurementSequence />}
    >
      {loading && <span data-mobile-route-loading="true" hidden />}
      <div className={loading ? "contents max-sm:hidden" : "contents"}>
        <MeasurementForm
          key={existing ? `record-${existing.id}-${isEditing ? "edit" : "view"}` : `${dateKey}-new-${previous?.id ?? "blank"}`}
          date={formDate}
          existing={existing}
          prefill={previous}
          readOnly={readOnly}
          onEdit={isRecord ? startEditing : undefined}
          onSaved={goToHistory}
        />
      </div>
    </DetailLayout>
  );
}

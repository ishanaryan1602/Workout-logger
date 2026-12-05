"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { format } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { CancelButton } from "@/components/ui";
import { MeasurementDateTakenError, updateMeasurement, upsertMeasurement } from "@/features/measurements/repository";
import { scrollPageToTop } from "@/lib/route-loader";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { MeasurementRecord } from "@/types";
import {
  GLASS_CELL_INPUT_CLASS,
  GlassExerciseLabel,
  GlassTableCard,
  GlassTableConnector,
  GlassTableRow,
  useCardScrollSnap,
  useScrollBottomSpace,
} from "@/components/glass-table";

const fields = [
  "bodyWeightKg",
  "leftArmCm",
  "rightArmCm",
  "chestCm",
  "waistCm",
  "shouldersCm",
  "leftThighCm",
  "rightThighCm",
] as const;

type MeasurementField = (typeof fields)[number];

const fieldMeta: Record<MeasurementField, { label: string; unit: "kg" | "cm" }> = {
  bodyWeightKg: { label: "Body weight", unit: "kg" },
  leftArmCm: { label: "Left arm", unit: "cm" },
  rightArmCm: { label: "Right arm", unit: "cm" },
  chestCm: { label: "Chest", unit: "cm" },
  waistCm: { label: "Waist", unit: "cm" },
  shouldersCm: { label: "Shoulders", unit: "cm" },
  leftThighCm: { label: "Left thigh", unit: "cm" },
  rightThighCm: { label: "Right thigh", unit: "cm" },
};

export function MeasurementForm({ date, existing, prefill, readOnly = false, onSaved, onEdit, onDateChange }: { date: Date; existing?: MeasurementRecord; prefill?: MeasurementRecord; readOnly?: boolean; onSaved: () => void; onEdit?: () => void; onDateChange?: (date: string) => void }) {
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    scrollPageToTop(scrollRef.current);
  }, [readOnly]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeField, setActiveField] = useState<MeasurementField>(fields[0]);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field, (existing ?? prefill)?.[field]?.toString() ?? ""]))
  );
  const bottomSpace = useScrollBottomSpace(scrollRef, ".measurement-section:last-of-type", fields.length);
  useCardScrollSnap(scrollRef, ".measurement-section", fields.length);

  useEffect(() => {
    const syncSelection = (event: Event) => {
      const detail = (event as CustomEvent<MeasurementField>).detail;
      if (fields.includes(detail)) setActiveField(detail);
    };
    window.addEventListener("measurement:select", syncSelection);
    return () => window.removeEventListener("measurement:select", syncSelection);
  }, []);

  function selectField(field: MeasurementField) {
    setActiveField(field);
    window.dispatchEvent(new CustomEvent("measurement:select", { detail: field }));
  }

  async function submit() {
    if (readOnly) return;
    setLoading(true);
    setMessage("");
    const payload: {
      measuredAt: string;
      bodyWeightKg?: number;
      leftArmCm?: number;
      rightArmCm?: number;
      chestCm?: number;
      waistCm?: number;
      shouldersCm?: number;
      leftThighCm?: number;
      rightThighCm?: number;
    } = { measuredAt: format(date, "yyyy-MM-dd") };
    // Read from state: mobile and desktop render separate inputs bound to the same values.
    for (const field of fields) {
      const value = values[field]?.trim();
      if (value) payload[field] = Number(value);
    }
    try {
      if (existing) {
        await updateMeasurement(existing.id, payload);
      } else {
        await upsertMeasurement(payload);
      }
      toast.success(
        existing ? "Measurements updated" : "Measurements saved",
        existing ? "Check-in updated in measurement history." : "Added to measurement history."
      );
      scrollPageToTop(scrollRef.current);
      onSaved();
      return;
    } catch (error) {
      const reason = error instanceof MeasurementDateTakenError ? error.message : "Add at least one measurement before saving.";
      toast.error("Measurements not saved", reason);
      setMessage(reason);
      setLoading(false);
    }
  }

  const actions = readOnly ? (
    <>
      <CancelButton fallbackHref="/training?section=measurement-history" />
      {onEdit ? (
        <button type="button" onClick={onEdit} className="card-btn inline-flex min-h-10 items-center rounded-xl px-4 text-sm font-medium">
          Edit
        </button>
      ) : (
        <Link href={`/measurements?date=${format(date, "yyyy-MM-dd")}`} className="card-btn inline-flex min-h-10 items-center rounded-xl px-4 text-sm font-medium">
          Edit
        </Link>
      )}
    </>
  ) : (
    <>
      <div data-measurement-form-cancel className="contents">
        <CancelButton fallbackHref={existing ? "/training?section=measurement-history" : "/training?section=calendar"} disabled={loading} />
      </div>
      <button type="button" data-open-date-picker className="card-btn-secondary h-10 rounded-xl px-3 text-sm font-medium sm:hidden">
        Choose date
      </button>
      <Link
        href="/training?section=calendar&measurement=1"
        className="card-btn-secondary hidden min-h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium sm:inline-flex"
      >
        <CalendarDays className="hidden h-4 w-4 sm:block" aria-hidden="true" />
        Choose date in Training calendar
      </Link>
      <button
        disabled={loading}
        type="submit"
        className="card-btn inline-flex min-h-10 items-center justify-center rounded-xl px-3 text-sm font-medium sm:px-5 disabled:cursor-wait disabled:opacity-60"
      >
        {loading ? <span data-mobile-route-loading="true" className="hidden sm:inline">{existing ? "Updating…" : "Saving…"}</span> : existing ? "Update" : "Save"}
      </button>
    </>
  );

  return (
    <form action={submit} data-measurement-log-form={!readOnly ? "true" : undefined} className="flex min-h-0 w-full flex-1 flex-col justify-between pb-0">
      <div className="grid min-h-0 flex-1 gap-6 min-[1281px]:grid-cols-[minmax(0,1fr)_22rem]">
        <div ref={scrollRef} className="measurement-scroll measurement-page-fields max-sm:-mx-[22px] -mt-4 min-h-0 overflow-y-auto max-sm:px-[22px] pt-4 sm:-mx-7 sm:-mt-5 sm:px-7 sm:pt-5" style={{ paddingBottom: bottomSpace }}>
          <div className="measure-reveal relative min-w-0 [-webkit-tap-highlight-color:transparent] sm:hidden">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted">{format(date, "EEEE")}</p>
            <h2 className="mt-0.5 truncate text-[1.375rem] font-semibold leading-tight tracking-tight text-ink">
              <time dateTime={format(date, "yyyy-MM-dd")}>{format(date, "d MMMM yyyy")}</time>
            </h2>
            {!readOnly && (
              // Tapping the date heading opens the native date picker.
              <input
                type="date"
                aria-label="Change measurement date"
                value={format(date, "yyyy-MM-dd")}
                max={format(new Date(), "yyyy-MM-dd")}
                onChange={(event) => {
                  const next = event.target.value;
                  if (!next) return;
                  if (onDateChange) onDateChange(next);
                  else router.replace(`/measurements?date=${next}`);
                }}
                onClick={(event) => {
                  try { event.currentTarget.showPicker?.(); } catch { /* picker already open or unsupported */ }
                }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            )}
          </div>

          <MobileMeasurementFields
            values={values}
            readOnly={readOnly}
            onChange={(field, value) => setValues((current) => ({ ...current, [field]: value }))}
          />

          <div className="contents max-sm:hidden">
          {fields.map((field, index) => {
            const { label, unit } = fieldMeta[field];
            const revealStyle = { "--exercise-reveal-delay": `${index * 180}ms` } as CSSProperties;
            return (
              <Fragment key={field}>
                <GlassExerciseLabel name={label} first={index === 0} style={revealStyle} />
                {index > 0 && (
                  <div className="hidden sm:block"><GlassTableConnector /></div>
                )}
                <GlassTableCard
                  id={field}
                  style={revealStyle}
                  tableClassName="measurement-field-table"
                  columns={3}
                  active={field === activeField}
                  onSelect={() => selectField(field)}
                  className={cn("measurement-section", existing && "history-detail-bordered")}
                >
                  <GlassTableRow comfortable>
                    <td className="hidden px-3 py-3 text-xs sm:table-cell font-light text-ink sm:whitespace-nowrap sm:px-4 min-[1281px]:text-sm min-[1281px]:font-normal">{label}</td>
                    <td className="hidden px-2 py-3 text-xs sm:table-cell font-medium text-muted sm:px-4">{unit}</td>
                    <td className="px-1.5 py-2 max-sm:py-3 sm:px-2">
                      <label className="relative block text-sm">
                        <span className="sr-only">
                          {label} ({unit})
                        </span>
                        <input
                          id={`measurement-${field}`}
                          name={field}
                          type="number"
                          readOnly={readOnly}
                          min="0"
                          step="0.1"
                          inputMode="decimal"
                          value={values[field]}
                          onChange={(event) =>
                            setValues((current) => ({ ...current, [field]: event.target.value }))
                          }
                          placeholder={unit}
                          className={`${GLASS_CELL_INPUT_CLASS} text-center sm:text-right`}
                        />
                        {values[field] && (
                          <span aria-hidden="true" className="pointer-events-none absolute left-[calc(50%+2rem)] top-1/2 -translate-y-1/2 text-xs text-muted sm:hidden">
                            {unit}
                          </span>
                        )}
                      </label>
                    </td>
                  </GlassTableRow>
                </GlassTableCard>
              </Fragment>
            );
          })}
          </div>
        </div>
      </div>
      <div className={cn("workout-action-bar flex flex-col items-end", !message && "max-sm:hidden")}>
        <div className="hidden flex-wrap items-center justify-end gap-3 sm:flex">{actions}</div>
        {message && <p className="mt-2 text-right text-xs text-negative">{message}</p>}
      </div>
    </form>
  );
}

const torsoFields: MeasurementField[] = ["shouldersCm", "chestCm", "waistCm"];
const limbRows: Array<{ label: string; left: MeasurementField; right: MeasurementField }> = [
  { label: "Arms", left: "leftArmCm", right: "rightArmCm" },
  { label: "Thighs", left: "leftThighCm", right: "rightThighCm" },
];

const MOBILE_INPUT_CLASS =
  "min-w-0 bg-transparent tabular-nums text-ink outline-none placeholder:text-muted/40 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

function MobileMeasurementFields({
  values,
  readOnly,
  onChange,
}: {
  values: Record<string, string>;
  readOnly: boolean;
  onChange: (field: MeasurementField, value: string) => void;
}) {
  function inputProps(field: MeasurementField) {
    return {
      id: `measurement-mobile-${field}`,
      type: "number",
      inputMode: "decimal" as const,
      min: "0",
      step: "0.1",
      readOnly,
      value: values[field] ?? "",
      placeholder: "0",
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => onChange(field, event.target.value),
    };
  }

  return (
    <div className="mt-5 space-y-5 pb-28 [-webkit-tap-highlight-color:transparent] sm:hidden">
      <label
        htmlFor="measurement-mobile-bodyWeightKg"
        className="frost-card flat-card measure-reveal block rounded-[1.5rem] px-5 pb-5 pt-4 transition-colors focus-within:border-purple/50"
        style={{ "--measure-delay": "60ms" } as CSSProperties}
      >
        <span className="block text-xs font-medium text-ink">Body weight</span>
        <span className="mt-3 flex items-baseline justify-center gap-1">
          <input
            {...inputProps("bodyWeightKg")}
            // Size the input to its content so "kg" sits right beside the number.
            style={{ width: numberWidth(values.bodyWeightKg) }}
            className={`${MOBILE_INPUT_CLASS} ios-large-text text-right text-5xl font-semibold tracking-tight`}
          />
          <span className="text-base text-muted">kg</span>
        </span>
      </label>

      <section aria-label="Torso" className="measure-reveal" style={{ "--measure-delay": "140ms" } as CSSProperties}>
        <h3 className="mb-2 px-1 text-[11px] font-medium uppercase tracking-wider text-muted">Torso</h3>
        <div className="frost-card flat-card divide-y divide-line/60 overflow-hidden rounded-2xl">
          {torsoFields.map((field) => (
            <label
              key={field}
              htmlFor={`measurement-mobile-${field}`}
              className="flex min-h-14 items-center justify-between gap-3 px-4"
            >
              <span className="text-sm text-ink">{fieldMeta[field].label}</span>
              <span className="flex items-baseline gap-1">
                <input {...inputProps(field)} className={`${MOBILE_INPUT_CLASS} w-20 text-right text-base font-medium`} />
                <span className="w-6 text-xs text-muted">cm</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section aria-label="Arms and legs" className="measure-reveal" style={{ "--measure-delay": "220ms" } as CSSProperties}>
        <h3 className="mb-2 px-1 text-[11px] font-medium uppercase tracking-wider text-muted">Arms &amp; legs</h3>
        <div className="frost-card flat-card overflow-hidden rounded-2xl">
          <div className="divide-y divide-line/60">
            {limbRows.map(({ label, left, right }) => (
              <div key={label} className="grid min-h-14 grid-cols-[1fr_5.5rem_5.5rem] items-center gap-2 px-4">
                <span className="text-sm text-ink">
                  {label}
                </span>
                {([[left, "L"], [right, "R"]] as const).map(([field, side]) => (
                  <label
                    key={field}
                    htmlFor={`measurement-mobile-${field}`}
                    className="flex items-baseline justify-center gap-1"
                  >
                    <span className="sr-only">{fieldMeta[field].label}</span>
                    <span aria-hidden="true" className="mr-0.5 text-[10px] font-medium text-muted/70">{side}</span>
                    <input {...inputProps(field)} style={{ width: numberWidth(values[field]) }} className={`${MOBILE_INPUT_CLASS} text-right text-base font-medium`} />
                    <span className="text-xs text-muted">cm</span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

/** Approximate rendered width of a number: digits ≈ 1ch, "." ≈ 0.4ch, so the unit hugs the value. */
function numberWidth(value: string | undefined) {
  const text = value || "0";
  const dots = (text.match(/[.,]/g) ?? []).length;
  return `${text.length - dots + dots * 0.4 + 0.1}ch`;
}

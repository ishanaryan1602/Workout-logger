"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { format } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { CalendarDays, Ruler, Scale, BicepsFlexed, ChevronLeft, Trash2, Pencil, MoreHorizontal } from "lucide-react";
import { CancelButton } from "@/components/ui";
import { deleteMeasurement, updateMeasurement, upsertMeasurement } from "@/features/measurements/repository";
import { scrollPageToTop } from "@/lib/route-loader";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { MeasurementRecord } from "@/types";
import {
  GLASS_CELL_INPUT_CLASS,
  GlassExerciseLabel,
  GlassTableCard,
  GlassTableConnector,
  GlassDatePill,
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

export function MeasurementForm({ date, existing, readOnly = false, onSaved }: { date: Date; existing?: MeasurementRecord; readOnly?: boolean; onSaved: () => void }) {
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    scrollPageToTop(scrollRef.current);
  }, [readOnly]);
  const [confirmDelete,setConfirmDelete]=useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeField, setActiveField] = useState<MeasurementField>(fields[0]);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field, existing?.[field]?.toString() ?? ""]))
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

  async function submit(_form: FormData) {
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
    for (const field of fields) {
      const value = values[field];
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
    } catch {
      toast.error("Measurements not saved", "Add at least one measurement before saving.");
      setMessage("Add at least one measurement before saving.");
      setLoading(false);
    }
  }

  const actions = readOnly ? (
    <>
      <CancelButton fallbackHref="/training?section=measurement-history" />
      <Link href={`/measurements?date=${format(date, "yyyy-MM-dd")}`} className="card-btn inline-flex min-h-10 items-center rounded-xl px-4 text-sm font-medium">
        Edit
      </Link>
    </>
  ) : (
    <>
      <CancelButton fallbackHref={existing ? "/training?section=measurement-history" : "/training?section=calendar"} disabled={loading} />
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
    <form action={submit} className="flex min-h-0 w-full flex-1 flex-col justify-between pb-0">
      <div className="rd-measurement hidden">
        <div className="rd-detail-top"><Link href="/training?section=measurement-history" aria-label="Back"><ChevronLeft/></Link><strong>{readOnly?"Measurement Details":existing?"Edit Measurement":"Log Measurement"}</strong>{readOnly&&<button type="button" aria-label="Delete measurement" onClick={()=>setConfirmDelete(true)}><MoreHorizontal/></button>}</div>
        <div className="rd-card rd-detail-hero"><Ruler size={24}/><div><h1>{readOnly?format(date,"EEE, MMM d, yyyy"):"Body Measurements"}</h1><p>{readOnly?"Full body measurements":existing?"Update your latest measurements":"Track your physique progress over time."}</p></div></div>
        {!readOnly&&<label className="rd-card rd-measure-date"><CalendarDays size={20}/>Date<input type="date" value={format(date,"yyyy-MM-dd")} onChange={e=>{if(e.target.value)router.replace("/measurements?date="+e.target.value)}}/></label>}
        {(readOnly?[{title:"Measurements",keys:fields}]:[{title:"Body Metrics",keys:["bodyWeightKg"] as const},{title:"Body Measurements",keys:fields.filter(f=>f!=="bodyWeightKg")}]).map(group=><section key={group.title}><h2>{group.title}</h2>{!readOnly&&<p>{group.title==="Body Metrics"?"Overall body information":"Circumference in centimeters (cm)"}</p>}<div className="rd-card rd-measure-rows">{group.keys.map(field=>{const {label,unit}=fieldMeta[field];const Icon=field==="bodyWeightKg"?Scale:field.includes("Arm")?BicepsFlexed:Ruler;return <label key={field}><Icon size={20}/><span>{label}</span>{readOnly?<strong>{values[field]||"—"} {values[field]?unit:""}</strong>:<div className="rd-measure-input"><input aria-label={label} type="number" min="0" step="0.1" inputMode="decimal" value={values[field]} onChange={e=>setValues(v=>({...v,[field]:e.target.value}))}/><small>{unit}</small></div>}</label>})}</div></section>)}
        <div className="rd-sheet-buttons">{readOnly?<><Link href={"/measurements?date="+format(date,"yyyy-MM-dd")}><Pencil size={16}/>Edit Measurement</Link><button type="button" onClick={()=>setConfirmDelete(true)}><Trash2 size={16}/>Delete</button></>:<><Link href="/training?section=measurement-history">Cancel</Link><button type="submit" disabled={loading}>{loading?"Saving…":existing?"Save Changes":"Save Measurement"}</button></>}</div>{message&&<p role="alert">{message}</p>}
        <Dialog.Root open={confirmDelete} onOpenChange={setConfirmDelete}><Dialog.Portal><Dialog.Overlay className="rd-detail-overlay"/><Dialog.Content className="rd-detail-dialog rd-measure-delete"><div className="rd-delete-icon"><Trash2 size={24}/></div><Dialog.Title>Delete this measurement?</Dialog.Title><Dialog.Description>This will permanently remove the measurement and its data. This action cannot be undone.</Dialog.Description><div className="rd-sheet-buttons"><button type="button" disabled={loading} onClick={()=>setConfirmDelete(false)}>Cancel</button><button type="button" disabled={loading} onClick={async()=>{if(!existing)return;setLoading(true);try{await deleteMeasurement(existing.id);setConfirmDelete(false);onSaved()}catch{setMessage("Could not delete measurement.");setLoading(false)}}}>Delete</button></div>{message&&<p role="alert">{message}</p>}</Dialog.Content></Dialog.Portal></Dialog.Root>
      </div><div className="rd-original-measurement grid min-h-0 flex-1 gap-6 min-[1281px]:grid-cols-[minmax(0,1fr)_22rem]">
        <div ref={scrollRef} className="measurement-scroll measurement-page-fields max-sm:-mx-[22px] -mt-4 min-h-0 overflow-y-auto max-sm:px-[22px] pt-4 sm:-mx-7 sm:-mt-5 sm:px-7 sm:pt-5" style={{ paddingBottom: bottomSpace }}>
          <GlassDatePill date={date} title="Measurement actions" actions={actions}
            onDateSelect={readOnly ? undefined : (nextDate) => router.replace(`/measurements?date=${format(nextDate, "yyyy-MM-dd")}`)} />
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
                  className="measurement-section"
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
      <div className={cn("rd-original-measurement workout-action-bar flex flex-col items-end", !message && "max-sm:hidden")}>
        <div className="hidden flex-wrap items-center justify-end gap-3 sm:flex">{actions}</div>
        {message && <p className="mt-2 text-right text-xs text-negative">{message}</p>}
      </div>
    </form>
  );
}

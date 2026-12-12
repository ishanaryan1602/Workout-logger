"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronDown, ChevronUp, Ellipsis, Minus, Plus, X } from "lucide-react";
import { DetailLayout } from "@/components/detail-layout";
import { Button } from "@/components/ui";
import { AnimatePresence, LayoutGroup, motion, Reorder, useDragControls } from "framer-motion";
import { GLASS_CELL_INPUT_CLASS } from "@/components/glass-table";
import { cn } from "@/lib/utils";
import { aboveNav, toast } from "@/lib/toast";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { clearWorkoutProgramCache } from "@/features/workouts/data/program-repository";
import {
  loadCatalog, newDayKey, saveProgram,
  type CatalogExercise, type EditorDay, type EditorExercise, type EditorProgram,
} from "@/features/workouts/data/program-editor";

// One spring for every row move, matching the navbar's feel; a field is an inset pill, the same shape three times.
const rowSpring = { type: "spring" as const, stiffness: 600, damping: 45, mass: 0.9 };
const layoutEase = { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const };

const radialSpring = { type: "spring" as const, stiffness: 420, damping: 26, mass: 0.75 };

/** One exercise row: press and drag the name to move it; sets and weight unit sit below with a top-right radial action bubble. Rep range is kept in the data but not edited here. */
function ExerciseRow({ exercise, index, first, last, menuOpen, onToggleMenu, onMoveUp, onMoveDown, onPatch, onRemove, onUnit }: {
  exercise: EditorExercise; index: number; first: boolean; last: boolean; menuOpen: boolean;
  onToggleMenu: () => void; onMoveUp: () => void; onMoveDown: () => void;
  onPatch: (patch: Partial<EditorExercise>) => void; onRemove: () => void; onUnit: () => void;
}) {
  const controls = useDragControls();
  const rowRef = useRef<HTMLDivElement>(null);
  const prevIndex = useRef(index);
  useEffect(() => {
    if (menuOpen && prevIndex.current !== index) {
      requestAnimationFrame(() => rowRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    }
    prevIndex.current = index;
  }, [index, menuOpen]);
  const actions = [
    { key: "up", label: `Move ${exercise.name} up`, x: -50, y: -14, disabled: first, danger: false, icon: <ChevronUp size={15} strokeWidth={2} aria-hidden="true" />, onClick: onMoveUp },
    { key: "delete", label: `Delete ${exercise.name}`, x: -42, y: 31, disabled: false, danger: true, icon: <Minus size={15} strokeWidth={2} aria-hidden="true" />, onClick: onRemove },
    { key: "down", label: `Move ${exercise.name} down`, x: 0, y: 52, disabled: last, danger: false, icon: <ChevronDown size={15} strokeWidth={2} aria-hidden="true" />, onClick: onMoveDown },
  ];
  return <Reorder.Item ref={rowRef} as="div" layout="position" value={exercise} dragListener={false} dragControls={controls} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ ...rowSpring, layout: layoutEase }}
    whileDrag={{ scale: 1.02, zIndex: 20 }} className={cn("relative scroll-mt-20 scroll-mb-24", menuOpen && "z-40")}>
    <div onPointerDown={(event) => controls.start(event)} className="flex min-h-[40px] w-full cursor-grab touch-none select-none items-center px-1 text-left text-ink active:cursor-grabbing">
      <span className="truncate text-[14px] font-medium">{exercise.name}</span>
    </div>
    <div className="relative">
      <div className={cn("program-exercise-card-frame transition-opacity duration-200", menuOpen && "pointer-events-none opacity-0")}>
        <div className="program-exercise-card workout-table-card flat-card divide-y divide-line/40 overflow-hidden rounded-2xl pl-4 pr-14">
          <label className="flex items-center justify-between py-3.5 text-sm text-ink">Sets<span className="flex items-baseline gap-1.5"><input aria-label={`${exercise.name} sets`} type="number" min={1} inputMode="numeric" className={cn(GLASS_CELL_INPUT_CLASS, "!w-10 !px-0 text-right !text-base [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none")} value={exercise.sets} onChange={(event) => onPatch({ sets: Number(event.target.value) })} /><span className="text-sm text-muted">sets</span></span></label>
          <button type="button" aria-label={`${exercise.name} unit: ${exercise.unit}`} className="flex w-full items-center justify-between py-3.5 text-sm text-ink" onClick={onUnit}>Weight<span className="text-sm text-muted">{exercise.unit}</span></button>
        </div>
      </div>
      <div data-exercise-menu-root={menuOpen ? "true" : undefined}>
        <AnimatePresence>
          {menuOpen && actions.map((item, idx) => (
            <motion.button
              key={item.key}
              type="button"
              aria-label={item.label}
              disabled={item.disabled}
              onClick={item.onClick}
              initial={{ x: 0, y: 0, scale: 0.35, opacity: 0, filter: "blur(4px)" }}
              animate={{
                x: item.x,
                y: item.y,
                scale: 1,
                opacity: item.disabled ? 0.35 : 1,
                filter: "blur(0px)",
                transition: { ...radialSpring, delay: idx * 0.035, opacity: { duration: 0.16, delay: idx * 0.035 }, filter: { duration: 0.16, delay: idx * 0.035 } },
                transitionEnd: { filter: "none" },
              }}
              exit={{
                x: 0,
                y: 0,
                scale: 0.35,
                opacity: 0,
                filter: "blur(4px)",
                transition: { duration: 0.18, ease: [0.4, 0, 1, 1], delay: (actions.length - 1 - idx) * 0.025 },
              }}
              whileTap={{ scale: 0.88 }}
              className={cn(
                "absolute right-0 top-0 z-30 inline-flex size-8 items-center justify-center rounded-full shadow-md disabled:pointer-events-none",
                item.danger
                  ? "bg-[hsl(var(--negative))] text-white/95 hover:bg-[hsl(var(--negative)/.9)]"
                  : "workout-table-card flat-card !animate-none !border-0 text-ink hover:opacity-90"
              )}
            >
              {item.icon}
            </motion.button>
          ))}
        </AnimatePresence>
        <button
          type="button"
          aria-label={menuOpen ? `Close ${exercise.name} actions` : `${exercise.name} actions`}
          aria-expanded={menuOpen}
          onClick={onToggleMenu}
          className="workout-table-card flat-card !animate-none !border-0 absolute right-0 top-0 z-40 inline-flex size-8 items-center justify-center rounded-full text-ink transition hover:opacity-90"
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={menuOpen ? "close" : "more"}
              className="grid place-items-center"
              initial={{ opacity: 0, scale: 0.55, rotate: -60, filter: "blur(3px)" }}
              animate={{ opacity: 1, scale: 1, rotate: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } }}
              exit={{ opacity: 0, scale: 0.55, rotate: 60, filter: "blur(3px)" }}
              transition={{ type: "spring", visualDuration: 0.24, bounce: 0.05, opacity: { duration: 0.1, ease: "easeOut" }, filter: { duration: 0.1, ease: "easeOut" } }}
            >
              {menuOpen ? <X size={15} strokeWidth={2} aria-hidden="true" /> : <Ellipsis size={15} strokeWidth={2} aria-hidden="true" />}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>
    </div>
  </Reorder.Item>;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function ProgramEditor() {
  const router = useRouter();
  const { current, loading, reload } = useWorkoutProgram();
  const [draft, setDraft] = useState<EditorProgram | null>(null);
  const [catalog, setCatalog] = useState<CatalogExercise[]>([]);
  const addTarget = useRef(0);
  const addRef = useRef<(item: CatalogExercise) => void>(() => {});
  const openAddRef = useRef<() => void>(() => {});
  const [saving, setSaving] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-exercise-menu-root='true']")) return;
      setOpenMenuId(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [openMenuId]);

  useEffect(() => {
    if (loading || draft) return;
    const program = current(new Date());
    setDraft(program ? {
      name: program.name,
      durationWeeks: program.durationWeeks,
      days: Object.values(program.days).filter((day) => !day.isRestDay).sort((a, b) => a.sortOrder - b.sortOrder).map((day) => ({
        dayKey: day.dayKey, label: day.label, weekdays: day.weekdays,
        exercises: day.exercises.map((exercise) => ({
          id: exercise.id, catalogId: exercise.catalog?.id, name: exercise.name, sets: exercise.sets,
          repRange: exercise.repRange ?? "", unit: exercise.unit ?? "kg", notes: exercise.notes, finisher: exercise.finisher,
        })),
      })),
    } : { name: "My program", durationWeeks: 16, days: [] });
  }, [loading, draft, current]);
  useEffect(() => { void loadCatalog().then(setCatalog).catch(() => toast.error("Could not load exercises", "Check your connection and reopen this page.")); }, []);


  // The nav bar's + menu owns the Save action and signals it here; the ref keeps the listener on the latest draft.
  const saveRef = useRef<() => void>(() => {});
  const unitTarget = useRef<[number, number] | null>(null);
  const removeTarget = useRef<[number, number | null] | null>(null);
  const removeRef = useRef<() => void>(() => {});
  const renameRef = useRef<(label: string) => void>(() => {});
  const dayTarget = useRef<number | null>(null);
  const weekdayRef = useRef<(weekday: number) => void>(() => {});
  const pager = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [height, setHeight] = useState<number>();
  const hasDraft = !!draft;
  useEffect(() => { // the pager is only as tall as the day on screen, so a short day leaves no empty space below it
    const slide = pager.current?.children[active] as HTMLElement | undefined;
    if (!slide) return;
    const observer = new ResizeObserver(() => setHeight(slide.offsetHeight));
    observer.observe(slide);
    return () => observer.disconnect();
  }, [active, hasDraft, draft?.days.length]);
  const dayCount = useRef(0);
  const dayTotal = draft?.days.length ?? 0;
  useEffect(() => { // a day added in the navbar slides into view
    if (dayCount.current && dayTotal > dayCount.current) requestAnimationFrame(() => pager.current?.scrollTo({ left: pager.current.scrollWidth, behavior: "smooth" }));
    dayCount.current = dayTotal;
  }, [dayTotal]);
  const addDayRef = useRef<() => void>(() => {});
  const unitRef = useRef<(unit: "kg" | "plates") => void>(() => {});
  useEffect(() => {
    const onSave = () => saveRef.current();
    const onAddDay = () => addDayRef.current();
    const onWeekday = (event: Event) => weekdayRef.current((event as CustomEvent<number>).detail);
    const onUnit = (event: Event) => unitRef.current((event as CustomEvent<"kg" | "plates">).detail);
    const onOpenAdd = () => openAddRef.current();
    window.addEventListener("form:program-add-exercise", onOpenAdd);
    const onAdd = (event: Event) => addRef.current((event as CustomEvent<CatalogExercise>).detail);
    window.addEventListener("form:add-exercise", onAdd);
    const onRemove = () => removeRef.current();
    const onRemoveCancel = (event: Event) => {
      const rowId = (event as CustomEvent<string>).detail;
      if (rowId) setOpenMenuId(rowId);
    };
    const onRename = (event: Event) => renameRef.current((event as CustomEvent<string>).detail);
    window.addEventListener("form:remove-confirm", onRemove);
    window.addEventListener("form:remove-cancel", onRemoveCancel);
    window.addEventListener("form:rename", onRename);
    window.addEventListener("form:program-save", onSave);
    window.addEventListener("form:unit-pick", onUnit);
    window.addEventListener("form:program-add-day", onAddDay);
    window.addEventListener("form:weekday-toggle", onWeekday);
    return () => { window.removeEventListener("form:program-add-exercise", onOpenAdd); window.removeEventListener("form:add-exercise", onAdd); window.removeEventListener("form:remove-confirm", onRemove); window.removeEventListener("form:remove-cancel", onRemoveCancel); window.removeEventListener("form:rename", onRename); window.removeEventListener("form:weekday-toggle", onWeekday); window.removeEventListener("form:program-add-day", onAddDay); window.removeEventListener("form:program-save", onSave); window.removeEventListener("form:unit-pick", onUnit); };
  }, []);

  if (!draft) return <div data-route-loading="true" className="min-h-[40vh]" aria-label="Loading program" />;
  const setDays = (days: EditorDay[]) => setDraft({ ...draft, days });
  const patchDay = (index: number, patch: Partial<EditorDay>) => setDays(draft.days.map((day, i) => i === index ? { ...day, ...patch } : day));
  const patchExercise = (d: number, e: number, patch: Partial<EditorExercise>) =>
    patchDay(d, { exercises: draft.days[d].exercises.map((exercise, i) => i === e ? { ...exercise, ...patch } : exercise) });
  const moveExercise = (d: number, from: number, to: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const list = [...prev.days[d].exercises];
      if (to < 0 || to >= list.length) return prev;
      const [item] = list.splice(from, 1);
      list.splice(to, 0, item);
      return { ...prev, days: prev.days.map((day, i) => i === d ? { ...day, exercises: list } : day) };
    });
  };
  // A weekday belongs to one day: toggling it on here takes it off the day that had it.
  const toggleWeekday = (d: number, weekday: number) => setDays(draft.days.map((day, i) => ({
    ...day,
    weekdays: i === d
      ? (day.weekdays.includes(weekday) ? day.weekdays.filter((w) => w !== weekday) : [...day.weekdays, weekday].sort((a, b) => a - b))
      : day.weekdays.filter((w) => w !== weekday),
  })));
  const addDay = () => setDays([...draft.days, { dayKey: newDayKey(`day-${draft.days.length + 1}`, new Set(draft.days.map((day) => day.dayKey))), label: `Day ${draft.days.length + 1}`, weekdays: [], exercises: [] }]);
  const addExercise = (d: number, item: CatalogExercise) => {
    if (draft.days[d].exercises.some((exercise) => exercise.id === item.id)) return toast.error("Already in this day", item.name);
    patchDay(d, { exercises: [...draft.days[d].exercises, { id: item.id, catalogId: item.id, name: item.name, sets: 2, repRange: "6–8", unit: "kg" }] });
  };
  const save = async () => {
    setSaving(true);
    try {
      await saveProgram(draft);
      clearWorkoutProgramCache(); reload();
      toast.success("Program saved", "Your changes apply to new sessions.", aboveNav);
      router.push("/settings#program");
    } catch (failure) {
      toast.error("Could not save", failure instanceof Error ? failure.message : "Try again.");
    } finally { setSaving(false); }
  };
  addDayRef.current = addDay;
  addRef.current = (item) => addExercise(addTarget.current, item);
  openAddRef.current = () => { addTarget.current = Math.min(active, draft.days.length - 1); window.dispatchEvent(new CustomEvent("form:open-add-exercise", { detail: catalog })); };
  removeRef.current = () => { const t = removeTarget.current; if (!t) return; if (t[1] === null) setDays(draft.days.filter((_, i) => i !== t[0])); else patchDay(t[0], { exercises: draft.days[t[0]].exercises.filter((_, i) => i !== t[1]) }); };
  renameRef.current = (label) => { const t = removeTarget.current; if (t) patchDay(t[0], { label }); };
  weekdayRef.current = (weekday) => { if (dayTarget.current !== null) toggleWeekday(dayTarget.current, weekday); };
  saveRef.current = () => { if (!saving) void save(); };
  unitRef.current = (unit) => { if (unitTarget.current) patchExercise(unitTarget.current[0], unitTarget.current[1], { unit }); };

  return <DetailLayout hideStatus showMobileTitle backHref="/settings#program" backLabel="Settings" currentLabel="Edit program" title="Edit program" description="Plan your days, weekdays and exercises. Changes apply to new sessions; logged workouts keep their original exercises.">
    <div className="grid w-full min-w-0 max-w-2xl grid-cols-[minmax(0,1fr)] gap-4 sm:pb-28">
      <div className="px-1">
        <input
          aria-label="Program name"
          className="w-full bg-transparent text-xl font-semibold tracking-tight text-ink outline-none placeholder:text-muted"
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
      </div>
      <div ref={pager} style={{ height }} onScroll={(event) => { const el = event.currentTarget; const i = Math.min(Math.round(el.scrollLeft / (el.clientWidth + 16)), el.children.length - 1); setActive(i); setHeight((el.children[i] as HTMLElement).offsetHeight); }} className="flex snap-x snap-mandatory items-start gap-4 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{draft.days.map((day, d) => <section key={day.dayKey} className="grid min-w-0 shrink-0 basis-full snap-center grid-cols-[minmax(0,1fr)] content-start gap-3">
        <div className="flex items-center gap-2">
          <button type="button" aria-label={`${day.label} weekdays`} title={day.weekdays.length ? day.weekdays.map((weekday) => WEEKDAYS[weekday]).join(" · ") : "Choose days"} className="inline-flex shrink-0 items-center justify-center text-muted transition hover:text-ink" onClick={() => { dayTarget.current = d; window.dispatchEvent(new CustomEvent("form:open-weekdays", { detail: day.weekdays })); }}><CalendarDays size={16} strokeWidth={2} aria-hidden="true" /></button>
          <button type="button" aria-label={`${day.label} options`} className="shrink-0 text-base font-semibold text-ink" onClick={() => { removeTarget.current = [d, null]; window.dispatchEvent(new CustomEvent("form:open-remove", { detail: { title: day.label, rename: true } })); }}>{day.label || "Day"}</button>
        </div>
        <LayoutGroup id={day.dayKey}>
          <Reorder.Group as="div" axis="y" values={day.exercises} onReorder={(exercises) => patchDay(d, { exercises })} className="flex flex-col gap-3">
            <AnimatePresence initial={false}>
              {day.exercises.map((exercise, e) => {
                const rowId = `${day.dayKey}:${exercise.id}`;
                return <ExerciseRow key={exercise.id} exercise={exercise} index={e} first={e === 0} last={e === day.exercises.length - 1}
                  menuOpen={openMenuId === rowId}
                  onToggleMenu={() => setOpenMenuId((cur) => cur === rowId ? null : rowId)}
                  onMoveUp={() => moveExercise(d, e, e - 1)}
                  onMoveDown={() => moveExercise(d, e, e + 1)}
                  onPatch={(patch) => patchExercise(d, e, patch)}
                  onRemove={() => { setOpenMenuId(null); removeTarget.current = [d, e]; window.dispatchEvent(new CustomEvent("form:open-remove", { detail: { title: exercise.name, rename: false, rowId } })); }}
                  onUnit={() => { unitTarget.current = [d, e]; window.dispatchEvent(new CustomEvent("form:open-unit", { detail: exercise.unit })); }} />;
              })}
            </AnimatePresence>
          </Reorder.Group>
        </LayoutGroup>
      </section>)}</div>
      <Button variant="outline" className="hidden justify-self-start sm:inline-flex" onClick={addDay}><Plus size={16} className="mr-1"/>Add day</Button>
      <div className="hidden justify-end sm:flex"><Button disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save program"}</Button></div>
    </div>
  </DetailLayout>;
}

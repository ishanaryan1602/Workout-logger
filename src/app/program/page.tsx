"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, CalendarDays, ChevronDown, ChevronUp, Ellipsis, Minus, Plus, X } from "lucide-react";
import { DetailLayout } from "@/components/detail-layout";
import { Button } from "@/components/ui";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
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

const radialEase = { duration: 0.28, ease: [0.16, 1, 0.3, 1] as const };

/** One exercise row: reorder from its action bubble; sets and weight unit sit below with a top-right radial action bubble. Rep range is kept in the data but not edited here. */
function ExerciseRow({ exercise, index, first, last, menuOpen, dimmed, onToggleMenu, onMoveUp, onMoveDown, onReplace, onPatch, onRemove, onUnit }: {
  exercise: EditorExercise; index: number; first: boolean; last: boolean; menuOpen: boolean; dimmed: boolean;
  onToggleMenu: () => void; onMoveUp: () => void; onMoveDown: () => void; onReplace: () => void;
  onPatch: (patch: Partial<EditorExercise>) => void; onRemove: () => void; onUnit: () => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  // The name glides between the row title and the middle of the card (shared layoutId).
  const nameMove = useReducedMotion() ? { duration: 0 } : { duration: 0.25, ease: [0.3, 0.3, 0.8, 1] as const }; // near-constant speed, easing only at the very end
  const name = <motion.span layoutId={`name-${exercise.id}`} layout="position" transition={nameMove} className="truncate text-[14px] font-medium text-ink">{exercise.name}</motion.span>;
  const prevIndex = useRef(index);
  useEffect(() => {
    if (menuOpen && prevIndex.current !== index) {
      requestAnimationFrame(() => rowRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    }
    prevIndex.current = index;
  }, [index, menuOpen]);
  const actions = [
    { key: "up", label: `Move ${exercise.name} up`, x: 0, y: -47, disabled: first, danger: false, icon: <ChevronUp size={15} strokeWidth={2} aria-hidden="true" />, onClick: onMoveUp },
    { key: "replace", label: `Replace ${exercise.name}`, x: -41, y: -24, disabled: false, danger: false, icon: <ArrowLeftRight size={15} strokeWidth={2} aria-hidden="true" />, onClick: onReplace },
    { key: "delete", label: `Delete ${exercise.name}`, x: -41, y: 24, disabled: false, danger: true, icon: <Minus size={15} strokeWidth={2} aria-hidden="true" />, onClick: onRemove },
    { key: "down", label: `Move ${exercise.name} down`, x: 0, y: 47, disabled: last, danger: false, icon: <ChevronDown size={15} strokeWidth={2} aria-hidden="true" />, onClick: onMoveDown },
  ];
  return <motion.div ref={rowRef} layout="position" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: dimmed ? 0.1 : 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ ...rowSpring, layout: layoutEase }} className={cn("relative scroll-mt-20 scroll-mb-24", menuOpen && "z-40")}>
    <div className="flex min-h-[40px] w-full items-center px-1 text-left">
      {!menuOpen && name}
    </div>
    <div className="relative">
      <div className={cn("program-exercise-card-frame relative transition-opacity duration-200", menuOpen && "pointer-events-none opacity-0")}>
        <div className={cn("program-exercise-card workout-table-card flat-card divide-y divide-line/40 overflow-hidden rounded-2xl pl-4 pr-14 [&>*]:transition-[opacity,visibility] [&>*]:duration-200", menuOpen && "divide-transparent [&>*]:invisible [&>*]:opacity-0")}>
          <label className="flex items-center justify-between py-3.5 text-sm text-ink">Sets<span className="flex items-baseline gap-1.5"><input aria-label={`${exercise.name} sets`} type="number" min={1} inputMode="numeric" className={cn(GLASS_CELL_INPUT_CLASS, "!w-10 !px-0 text-right !text-base [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none")} value={exercise.sets} onChange={(event) => onPatch({ sets: Number(event.target.value) })} /><span className="text-sm text-muted">sets</span></span></label>
          <button type="button" aria-label={`${exercise.name} unit: ${exercise.unit}`} className="flex w-full items-center justify-between py-3.5 text-sm text-ink" onClick={onUnit}>Weight<span className="text-sm text-muted">{exercise.unit}</span></button>
        </div>
      </div>
      {menuOpen && <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-20">{name}</div>}
      <div data-exercise-menu-root={menuOpen ? "true" : undefined}>
        <AnimatePresence>
          {menuOpen && actions.map((item, idx) => (
            <motion.button
              key={item.key}
              type="button"
              aria-label={item.label}
              disabled={item.disabled}
              onClick={item.onClick}
              initial={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
              animate={{
                x: item.x,
                y: item.y,
                scale: 1,
                opacity: 1,
                transition: { ...radialEase, delay: idx * 0.03, opacity: { duration: 0.18, delay: idx * 0.03, ease: "easeOut" } },
              }}
              exit={{
                x: 0,
                y: 0,
                scale: 0.4,
                opacity: 0,
                transition: { duration: 0.2, ease: [0.4, 0, 1, 1], delay: (actions.length - 1 - idx) * 0.025 },
              }}
              whileTap={{ scale: 0.88 }}
              className={cn(
                "program-menu-glow absolute right-0 top-0 z-30 inline-flex size-8 items-center justify-center rounded-full disabled:pointer-events-none",
                item.danger
                  ? "bg-[hsl(var(--negative))] text-white/95 hover:bg-[hsl(var(--negative)/.9)]"
                  : "workout-table-card flat-card !animate-none !border-0 text-ink hover:opacity-90"
              )}
            >
              <span className={cn("grid place-items-center", item.disabled && "opacity-35")}>{item.icon}</span>
            </motion.button>
          ))}
        </AnimatePresence>
        <button
          type="button"
          aria-label={menuOpen ? `Close ${exercise.name} actions` : `${exercise.name} actions`}
          aria-expanded={menuOpen}
          onClick={onToggleMenu}
          className={cn(menuOpen && "program-menu-glow", "workout-table-card flat-card !animate-none !border-0 absolute right-0 top-0 z-40 inline-flex size-8 items-center justify-center rounded-full text-ink transition hover:opacity-90")}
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
  </motion.div>;
}

// The editor always has at least one day, so "Add exercise" has somewhere to go.
const firstDay = (): EditorDay => ({ dayKey: newDayKey("day-1", new Set()), label: "Day 1", weekdays: [], exercises: [] });

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function ProgramEditor() {
  const router = useRouter();
  const { current, loading, reload } = useWorkoutProgram();
  const [draft, setDraft] = useState<EditorProgram | null>(null);
  const [catalog, setCatalog] = useState<CatalogExercise[]>([]);
  const addTarget = useRef(0);
  // Row being swapped out; null means the picker adds a new row.
  const replaceTarget = useRef<number | null>(null);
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
    const loaded: EditorProgram = program ? {
      name: program.name,
      durationWeeks: program.durationWeeks,
      days: Object.values(program.days).filter((day) => !day.isRestDay).sort((a, b) => a.sortOrder - b.sortOrder).map((day) => ({
        dayKey: day.dayKey, label: day.label, weekdays: day.weekdays,
        exercises: day.exercises.map((exercise) => ({
          id: exercise.id, catalogId: exercise.catalog?.id, name: exercise.name, sets: exercise.sets,
          repRange: exercise.repRange ?? "", unit: exercise.unit ?? "kg", notes: exercise.notes, finisher: exercise.finisher,
        })),
      })),
    } : { name: "My program", durationWeeks: 16, days: [] };
    setDraft(loaded.days.length ? loaded : { ...loaded, days: [firstDay()] });
  }, [loading, draft, current]);
  useEffect(() => { void loadCatalog().then(setCatalog).catch(() => toast.error("Could not load exercises", "Check your connection and reopen this page.")); }, []);


  // The nav bar's + menu owns the Save action and signals it here; the ref keeps the listener on the latest draft.
  const saveRef = useRef<() => void>(() => {});
  const unitTarget = useRef<[number, number] | null>(null);
  const removeTarget = useRef<[number, number | "all" | null] | "all" | null>(null);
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
  const bulkRef = useRef<(scope: "day" | "program") => void>(() => {});
  const unitRef = useRef<(unit: "kg" | "plates") => void>(() => {});
  useEffect(() => {
    const onSave = () => saveRef.current();
    const onAddDay = () => addDayRef.current();
    const onWeekday = (event: Event) => weekdayRef.current((event as CustomEvent<number>).detail);
    const onUnit = (event: Event) => unitRef.current((event as CustomEvent<"kg" | "plates">).detail);
    const onOpenAdd = () => openAddRef.current();
    window.addEventListener("form:program-add-exercise", onOpenAdd);
    const onClearDay = () => bulkRef.current("day");
    const onDeleteAll = () => bulkRef.current("program");
    window.addEventListener("form:program-clear-day", onClearDay);
    window.addEventListener("form:program-delete-all", onDeleteAll);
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
    return () => { window.removeEventListener("form:program-clear-day", onClearDay); window.removeEventListener("form:program-delete-all", onDeleteAll); window.removeEventListener("form:program-add-exercise", onOpenAdd); window.removeEventListener("form:add-exercise", onAdd); window.removeEventListener("form:remove-confirm", onRemove); window.removeEventListener("form:remove-cancel", onRemoveCancel); window.removeEventListener("form:rename", onRename); window.removeEventListener("form:weekday-toggle", onWeekday); window.removeEventListener("form:program-add-day", onAddDay); window.removeEventListener("form:program-save", onSave); window.removeEventListener("form:unit-pick", onUnit); };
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
  const addDay = () => {
    setDays([...draft.days, { dayKey: newDayKey(`day-${draft.days.length + 1}`, new Set(draft.days.map((day) => day.dayKey))), label: `Day ${draft.days.length + 1}`, weekdays: [], exercises: [] }]);
    // The new day slides into view (dayTotal effect) with the multi-select picker already open.
    addTarget.current = draft.days.length;
    replaceTarget.current = null;
    window.dispatchEvent(new CustomEvent("form:open-add-exercise", { detail: { items: catalog, multi: true } }));
  };
  const addExercise = (d: number, item: CatalogExercise) => {
    // The picker only lists exercises not yet in the day, so a second tap means "undo".
    if (draft.days[d].exercises.some((exercise) => exercise.id === item.id)) return patchDay(d, { exercises: draft.days[d].exercises.filter((exercise) => exercise.id !== item.id) });
    patchDay(d, { exercises: [...draft.days[d].exercises, { id: item.id, catalogId: item.id, name: item.name, sets: 2, repRange: "6–8", unit: "kg",
      // A replaced row may still hold this id as its key.
      rowKey: draft.days[d].exercises.some((exercise) => exercise.rowKey === item.id) ? `${item.id}~${Date.now()}` : undefined }] });
  };
  const openPicker = (d: number, row: number | null) => {
    addTarget.current = d;
    replaceTarget.current = row;
    setOpenMenuId(null);
    const inDay = new Set(draft.days[d].exercises.map((exercise) => exercise.id));
    window.dispatchEvent(new CustomEvent("form:open-add-exercise", { detail: { items: catalog.filter((item) => !inDay.has(item.id)), multi: row === null } }));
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
  addRef.current = (item) => {
    const row = replaceTarget.current;
    // A replace is a single pick; adding keeps the target until the picker is reopened.
    replaceTarget.current = null;
    if (row === null) return addExercise(addTarget.current, item);
    // Sets, rep range and unit stay; notes belonged to the old exercise.
    const old = draft.days[addTarget.current].exercises[row];
    patchExercise(addTarget.current, row, { id: item.id, catalogId: item.id, name: item.name, notes: undefined, rowKey: old.rowKey ?? old.id }); // same key, so the row is updated in place
    setOpenMenuId(`${draft.days[addTarget.current].dayKey}:${item.id}`); // the swapped row stays in menu mode
  };
  openAddRef.current = () => openPicker(Math.min(active, draft.days.length - 1), null);
  const goToDay = (i: number) => {
    setActive(i);
    requestAnimationFrame(() => {
      const list = pager.current;
      const slide = list?.children[i] as HTMLElement | undefined;
      if (list && slide) list.scrollTo({ left: slide.offsetLeft - (list.children[0] as HTMLElement).offsetLeft, behavior: "smooth" });
    });
  };
  bulkRef.current = (scope) => { // confirmed in the nav sheet; nothing is stored until Save
    const d = Math.min(active, draft.days.length - 1);
    removeTarget.current = scope === "day" ? [d, "all"] : "all";
    const detail = scope === "day"
      ? { title: `Clear ${draft.days[d].label || "this day"}?`, note: "Removes this day and its exercises.", rename: false }
      : { title: "Delete all days?", note: "Removes every day and exercise in this program.", rename: false };
    window.dispatchEvent(new CustomEvent("form:open-remove", { detail }));
  };
  removeRef.current = () => { const t = removeTarget.current; if (!t) return; if (t === "all") { setDays([firstDay()]); setActive(0); } else if (t[1] === null || t[1] === "all") { // an emptied day goes too; land on the one before it
    const rest = draft.days.filter((_, i) => i !== t[0]); setDays(rest.length ? rest : [firstDay()]); goToDay(Math.max(0, t[0] - 1)); } else patchDay(t[0], { exercises: draft.days[t[0]].exercises.filter((_, i) => i !== t[1]) }); };
  renameRef.current = (label) => { const t = removeTarget.current; if (Array.isArray(t)) patchDay(t[0], { label }); };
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
      {draft.days.length > 1 && <div className="flex justify-center">
        {draft.days.map((day, i) => {
          const current = i === Math.min(active, draft.days.length - 1);
          return <button key={day.dayKey} type="button" aria-label={`Show ${day.label || "day"}`} aria-current={current} className="flex h-6 items-center px-[3px]" onClick={() => goToDay(i)}>
            <span aria-hidden="true" className={cn("h-1.5 rounded-full transition-all duration-300", current ? "w-4 bg-ink" : "w-1.5 bg-muted/40")} />
          </button>;
        })}
      </div>}
      <div ref={pager} style={{ height }} onScroll={(event) => { const el = event.currentTarget; const i = Math.min(Math.round(el.scrollLeft / (el.clientWidth + 16)), el.children.length - 1); setActive(i); setHeight((el.children[i] as HTMLElement).offsetHeight); }} className="flex snap-x snap-mandatory items-start gap-4 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{draft.days.map((day, d) => <section key={day.dayKey} className="grid min-w-0 shrink-0 basis-full snap-center grid-cols-[minmax(0,1fr)] content-start gap-3">
        <div className="flex items-center gap-2">
          <button type="button" aria-label={`${day.label} weekdays`} title={day.weekdays.length ? day.weekdays.map((weekday) => WEEKDAYS[weekday]).join(" · ") : "Choose days"} className="inline-flex shrink-0 items-center justify-center text-muted transition hover:text-ink" onClick={() => { dayTarget.current = d; window.dispatchEvent(new CustomEvent("form:open-weekdays", { detail: day.weekdays })); }}><CalendarDays size={16} strokeWidth={2} aria-hidden="true" /></button>
          <button type="button" aria-label={`${day.label} options`} className="shrink-0 text-base font-semibold text-ink" onClick={() => { removeTarget.current = [d, null]; window.dispatchEvent(new CustomEvent("form:open-remove", { detail: { title: day.label, rename: true } })); }}>{day.label || "Day"}</button>
        </div>
        {!day.exercises.length && <p className="text-sm leading-6 text-muted">No exercises yet. Tap <span className="text-ink">+</span> below to add one, the calendar icon to pick its weekdays, or the day name to rename it.</p>}
        <LayoutGroup id={day.dayKey}>
          <div className="flex flex-col gap-3">
            <AnimatePresence initial={false}>
              {day.exercises.map((exercise, e) => {
                const rowId = `${day.dayKey}:${exercise.id}`;
                return <ExerciseRow key={exercise.rowKey ?? exercise.id} exercise={exercise} index={e} first={e === 0} last={e === day.exercises.length - 1}
                  menuOpen={openMenuId === rowId}
                  dimmed={openMenuId !== null && openMenuId !== rowId}
                  onToggleMenu={() => setOpenMenuId((cur) => cur === rowId ? null : rowId)}
                  onMoveUp={() => moveExercise(d, e, e - 1)}
                  onMoveDown={() => moveExercise(d, e, e + 1)}
                  onReplace={() => openPicker(d, e)}
                  onPatch={(patch) => patchExercise(d, e, patch)}
                  onRemove={() => { setOpenMenuId(null); removeTarget.current = [d, e]; window.dispatchEvent(new CustomEvent("form:open-remove", { detail: { title: exercise.name, rename: false, rowId } })); }}
                  onUnit={() => { unitTarget.current = [d, e]; window.dispatchEvent(new CustomEvent("form:open-unit", { detail: exercise.unit })); }} />;
              })}
            </AnimatePresence>
          </div>
        </LayoutGroup>
      </section>)}</div>
      <Button variant="outline" className="hidden justify-self-start sm:inline-flex" onClick={addDay}><Plus size={16} className="mr-1"/>Add day</Button>
      <div className="hidden justify-end sm:flex"><Button disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save program"}</Button></div>
    </div>
  </DetailLayout>;
}

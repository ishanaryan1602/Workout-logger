"use client";



import { motion, PresenceContext, useReducedMotion } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, useState, type TouchEvent } from "react";
import { addDays, addMonths, endOfMonth, endOfWeek, format, isAfter, isSameDay, isSameMonth, startOfMonth, startOfToday, startOfWeek, subMonths } from "date-fns";

const EASE = [0.22, 1, 0.36, 1] as const;
const weekdays = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

function calendarDays(month: Date) {
  const from = startOfWeek(startOfMonth(month));
  const to = endOfWeek(endOfMonth(month));
  const days: Date[] = [];

  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

export type CalendarProps = {
  initialMonth?: Date;
  month?: Date;
  selectedDate?: Date;
  markedDates?: Date[];
  workoutDates?: Date[];
  measurementDates?: Date[];
  entries?: CalendarEntry[];
  showMarkers?: boolean;
  hideHeader?: boolean;
  monthTransition?: "stack" | "compact" | "next" | "previous";
  layout?: "stack" | "compact";
  variant?: "default" | "compact";
  onLayoutChange?: (layout: "stack" | "compact") => void;
  onDateSelect?: (date: Date) => void;
};

function LayoutIcon({ type }: { type: "stack" | "compact" }) {
  if (type === "stack") return <svg aria-hidden="true" className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none"><rect x="2.5" y="2.5" width="4" height="4" rx=".7" stroke="currentColor" strokeWidth="1.1" /><rect x="9.5" y="2.5" width="4" height="4" rx=".7" stroke="currentColor" strokeWidth="1.1" /><rect x="2.5" y="9.5" width="4" height="4" rx=".7" stroke="currentColor" strokeWidth="1.1" /><rect x="9.5" y="9.5" width="4" height="4" rx=".7" stroke="currentColor" strokeWidth="1.1" /></svg>;
  return <svg aria-hidden="true" className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none"><path d="M2.5 4h11M2.5 8h11M2.5 12h11" stroke="currentColor" strokeLinecap="round" strokeWidth="1.2" /></svg>;
}

export function CalendarLayoutToggle({layout,onChange}:{layout:"stack"|"compact";onChange:(layout:"stack"|"compact")=>void}){return <div className="frost-pill relative grid grid-cols-2 items-center gap-1 rounded-lg p-1"><span aria-hidden="true" className="frost-subcard pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-md transition-transform duration-300 ease-out" style={{transform:layout==="compact"?"translateX(100%)":"translateX(0)"}} />{([["stack","Stack"],["compact","Rows"]] as const).map(([id,label])=><button key={id} type="button" aria-pressed={layout===id} onClick={()=>onChange(id)} className={`relative z-10 inline-flex min-w-20 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] transition ${layout===id?"text-ink":"text-muted hover:text-ink"}`}><LayoutIcon type={id}/>{label}</button>)}</div>}

type CalendarMeasurement = { label: string; value: string; logged: boolean };
type CalendarEntry = { date: Date; meta: string; measurements: CalendarMeasurement[] };

function CalendarAgenda({ month, entries, workoutDates, measurementDates, selectedDate, today, transition, onDateSelect }: { month: Date; entries: CalendarEntry[]; workoutDates: Date[]; measurementDates: Date[]; selectedDate?: Date; today: Date; transition: string; onDateSelect?: (date: Date) => void }) {
  const reduced = useReducedMotion();
  const focusDate = selectedDate ?? today;
  const activeDate = isSameMonth(focusDate, month) ? focusDate : startOfMonth(month);
  const monthDays = calendarDays(month).filter((day) => isSameMonth(day, month));
  const orderedDays = [...monthDays.filter((day) => day >= activeDate), ...monthDays.filter((day) => day < activeDate)];

  return <motion.div className="calendar-agenda" {...(reduced ? { initial: false as const } : { initial: transition === "next" ? { opacity: 0, y: -14 } : transition === "previous" ? { opacity: 0, y: 14 } : { y: 4, scaleY: 0.98 }, animate: { opacity: 1, y: 0, scaleY: 1, transition: { duration: 0.24, ease: EASE } }, style: { transformOrigin: "top" } })}>
    <div className="max-h-[32rem] overflow-y-auto" role="list" aria-label={`${format(month, "MMMM yyyy")} measurement entries`}>
      {orderedDays.map((date, index) => {
        const entry = entries.find((item) => isSameDay(item.date, date));
        const workoutLogged = workoutDates.some((loggedDate) => isSameDay(loggedDate, date));
        const measurementLogged = measurementDates.some((loggedDate) => isSameDay(loggedDate, date));
        const active = isSameDay(date, activeDate);
        const future = isAfter(date, today);
        return <motion.button key={date.toISOString()} type="button" disabled={future} onClick={() => onDateSelect?.(date)} {...(reduced ? { initial: false as const } : { initial: { opacity: 0, y: transition === "next" ? -14 : transition === "previous" ? 14 : -10 }, animate: { opacity: 1, y: 0, transition: { duration: 0.24, ease: EASE, delay: Math.min(index, 10) * 0.028 } } })} className={`calendar-agenda-row group grid w-full grid-cols-[4.5rem_minmax(0,1fr)] gap-4 px-2 py-3 text-left transition-colors ${active ? "text-ink" : "text-muted"} ${future ? "cursor-not-allowed opacity-35" : ""}`} role="listitem">
          <span className={`flex flex-col items-center justify-center py-1 ${active ? "text-purple" : ""}`}>
            <span className="text-xl font-medium leading-none">{format(date, "d")}</span>
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-[.12em]">{format(date, "EEE")}</span>
          </span>
          <span className="min-w-0 self-center">
            <span className="flex flex-wrap items-center gap-2 text-sm font-medium"><span>{format(date, "d MMMM yyyy")}</span></span>
            <span className="mt-2 grid gap-1.5 text-[10px] text-muted"><span className="flex items-center gap-1.5"><span className={`h-1.5 w-1.5 rounded-full ${workoutLogged ? "bg-purple" : "bg-line/40"}`} />Workout</span><span className="flex items-center gap-1.5"><span className={`h-1.5 w-1.5 rounded-full ${measurementLogged ? "bg-rose-400" : "bg-line/40"}`} />Measurements</span></span>
            {entry && <span className="mt-2 grid gap-1 text-xs">{entry.measurements.filter((measurement) => measurement.logged).map((measurement) => <span key={measurement.label} className="text-muted">{measurement.label} <span className="tabular-nums">{measurement.value}</span></span>)}</span>}
          </span>
        </motion.button>;
      })}
    </div>
  </motion.div>;
}

/** A reusable month calendar for date-based features across FORM. */
export function Calendar({ initialMonth = startOfToday(), month: controlledMonth, selectedDate, markedDates = [], workoutDates = [], measurementDates = markedDates, entries = [], showMarkers = true, hideHeader = false, monthTransition, layout: controlledLayout, variant = "default", onLayoutChange, onDateSelect }: CalendarProps) {
  const [internalMonth, setInternalMonth] = useState(startOfMonth(initialMonth));
  const month = controlledMonth ? startOfMonth(controlledMonth) : internalMonth;
  const [hoveredDate, setHoveredDate] = useState<Date | undefined>();
  const [internalLayout, setInternalLayout] = useState<"stack" | "compact">("stack");
  const layout = controlledLayout ?? internalLayout;
  const isMini = variant === "compact";
  const swipeEnabled = !isMini && !controlledMonth && !hideHeader && layout === "stack";
  const reduced = useReducedMotion();
  // Phones slide the whole grid sideways (swipe); wider screens drop the cells in one by one.
  const [isPhone, setIsPhone] = useState(false);
  useLayoutEffect(() => { setIsPhone(window.matchMedia("(width < 640px)").matches); }, []);
  const phoneSlide = isPhone && (swipeEnabled || hideHeader);
  const rowHeight = isMini ? 38 : 90;
  const headerHeight = isMini ? 28 : 40;
  const [internalTransition, setInternalTransition] = useState<"stack" | "compact" | "next" | "previous">("stack");
  const transition = controlledMonth ? (monthTransition ?? internalTransition) : internalTransition;
  const previousLayout = useRef(layout);
  const gridRef = useRef<HTMLDivElement>(null);
  // `animate` is always present so a prop swap (phone detected after first render) still settles at the rest pose.
  const settled = { initial: false as const, animate: { opacity: 1, x: 0, y: 0, scaleY: 1, transition: { duration: 0 } } };
  const gridMotion = reduced ? settled : phoneSlide
    ? (transition === "next" || transition === "previous" ? { initial: { opacity: 0.45, x: transition === "next" ? "32%" : "-32%" }, animate: { opacity: 1, x: 0, y: 0, scaleY: 1, transition: { duration: 0.38, ease: EASE } } } : settled)
    : { initial: transition === "next" ? { opacity: 0, y: -14 } : transition === "previous" ? { opacity: 0, y: 14 } : { opacity: 0.82, y: -4, scaleY: 0.98 }, animate: { opacity: 1, y: 0, scaleY: 1, transition: { duration: 0.24, ease: EASE } }, style: { transformOrigin: "top" } };
  const [gridHeight, setGridHeight] = useState<number>();
  const days = calendarDays(month);
  const today = startOfToday();
  const canGoForward = isAfter(today, endOfMonth(month));
  const indicatorDate = hoveredDate ?? selectedDate ?? today;
  const indicatorIndex = indicatorDate ? days.findIndex((day) => isSameDay(day, indicatorDate)) : -1;
  const indicatorColumn = indicatorIndex >= 0 ? indicatorIndex % 7 : -1;
  const indicatorRow = indicatorIndex >= 0 ? Math.floor(indicatorIndex / 7) : -1;
  const indicatorHasEntry = indicatorDate ? workoutDates.some((loggedDate) => isSameDay(loggedDate, indicatorDate)) || measurementDates.some((loggedDate) => isSameDay(loggedDate, indicatorDate)) : false;
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const suppressTapUntil = useRef(0);
  function moveMonth(direction: "next" | "previous") { setInternalMonth((current) => direction === "next" ? addMonths(current, 1) : subMonths(current, 1)); }
  function startSwipe(event: TouchEvent<HTMLDivElement>) {
    swipeStart.current = swipeEnabled && window.matchMedia("(width < 640px)").matches && event.touches.length === 1
      ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  }
  function endSwipe(event: TouchEvent<HTMLDivElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || event.touches.length || !event.changedTouches.length) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    suppressTapUntil.current = Date.now() + 400;
    const direction = dx > 0 ? "previous" : "next";
    if (direction === "next" && !canGoForward) return;
    setHoveredDate(undefined);
    setInternalTransition(direction);
    moveMonth(direction);
  }
  useEffect(() => {
    if (previousLayout.current !== layout) {
      setInternalTransition(layout);
      previousLayout.current = layout;
    }
  }, [layout]);
  useLayoutEffect(() => {
    if (layout === "compact") return;
    const nextHeight = gridRef.current?.scrollHeight;
    if (nextHeight == null) return;
    setGridHeight((current) => current ?? nextHeight);
    const frame = window.requestAnimationFrame(() => setGridHeight(nextHeight));
    return () => window.cancelAnimationFrame(frame);
  }, [month, layout]);

  // Isolated from any ancestor AnimatePresence (the navbar date picker sits in one with initial={false}, which would swallow the month slide).
  return <PresenceContext.Provider value={null}><div className={isMini ? "flex h-full w-full flex-col" : "w-full"} onMouseLeave={() => setHoveredDate(undefined)}>
    {!isMini && !hideHeader && (
      <div className={`${swipeEnabled ? "hidden sm:flex" : "flex"} items-center justify-center gap-6 pb-4 pt-0 sm:gap-24 sm:pb-[50px]`}>
        <button type="button" aria-label="Previous month" onClick={() => { setInternalTransition("previous"); moveMonth("previous"); }} className="card-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:text-ink"><svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" /></svg></button>
        <p className="min-w-32 text-center text-sm font-semibold tracking-tight">{format(month, "MMMM yyyy")}</p>
        <button type="button" aria-label="Next month" disabled={!canGoForward} onClick={() => { setInternalTransition("next"); moveMonth("next"); }} className="card-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:text-ink disabled:pointer-events-none disabled:opacity-30"><svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" /></svg></button>
      </div>
    )}
    {layout === "compact" ? <CalendarAgenda month={month} entries={entries} workoutDates={workoutDates} measurementDates={measurementDates} selectedDate={selectedDate} today={today} transition={transition} onDateSelect={onDateSelect} /> : <div className={`overflow-hidden transition-[height] duration-500 ease-[cubic-bezier(.22,1,.36,1)] ${isMini ? "flex flex-1 flex-col" : "max-sm:overflow-visible sm:min-h-[580px]"}`}>
    <div className={isMini ? "contents" : "mobile-calendar-card frost-card rounded-3xl px-4 pb-6 pt-5 max-sm:overflow-hidden max-sm:[touch-action:pan-y_pinch-zoom] sm:contents"} onTouchStart={startSwipe} onTouchEnd={endSwipe} onTouchCancel={() => { swipeStart.current = null; }} onClickCapture={(event) => { if (Date.now() < suppressTapUntil.current) { event.preventDefault(); event.stopPropagation(); } }}>
    {swipeEnabled && <p className="mb-3 text-center text-sm font-semibold tracking-tight sm:hidden" aria-live="polite">{format(month, "MMMM yyyy")}</p>}
    <motion.div key={`${format(month, "yyyy-MM")}-${layout}`} ref={gridRef} {...gridMotion} style={{ gridTemplateRows: isMini ? `${headerHeight}px repeat(${Math.ceil(days.length / 7)}, minmax(38px, 1fr))` : `var(--calendar-header-height, ${headerHeight}px) repeat(${Math.ceil(days.length / 7)}, var(--calendar-row-height, ${rowHeight}px))` }} className={`relative grid grid-cols-7 text-center ${swipeEnabled || hideHeader ? "mobile-swipe-grid " : ""}${isMini ? "flex-1 " : "max-sm:[--calendar-header-height:34px] max-sm:[--calendar-row-height:55px] max-sm:[--calendar-marker-offset:45px] "}calendar-transition-${transition === "next" || transition === "previous" ? transition : layout} ${transition==="next"?"month-slide-next":transition==="previous"?"month-slide-previous":""}`} role="grid" aria-label={format(month, "MMMM yyyy")}>
      {weekdays.map((weekday) => <div key={weekday} className={`flex items-center justify-center text-[10px] font-semibold uppercase tracking-[.14em] text-muted ${isMini ? "h-7" : "h-full"}`} role="columnheader">{weekday}</div>)}
      {days.map((day, index) => {
        const outside = !isSameMonth(day, month);
        if (outside) return <div key={day.toISOString()} role="gridcell" aria-disabled="true" />;
        const selected = selectedDate ? isSameDay(day, selectedDate) : false;
        const workoutLogged = workoutDates.some((loggedDate) => isSameDay(day, loggedDate));
        const measurementLogged = measurementDates.some((loggedDate) => isSameDay(day, loggedDate));
        const future = isAfter(day, today);
        const dots = showMarkers && (
          <span className={`${isMini ? "mt-1" : layout === "stack" ? "mt-1" : "mt-4"} flex h-1.5 items-center justify-center gap-1`}>
            {workoutLogged && (
              <span
                aria-label="Workout logged"
                className={`rounded-full bg-purple ${isMini ? "h-[3px] w-[3px]" : "h-1 w-1 sm:h-1.5 sm:w-1.5"}`}
              />
            )}
            {measurementLogged && (
              <span
                aria-label="Measurement logged"
                className={`rounded-full bg-rose-400 ${isMini ? "h-[3px] w-[3px]" : "h-1 w-1 sm:h-1.5 sm:w-1.5"}`}
              />
            )}
          </span>
        );
        return <motion.div key={day.toISOString()} {...(phoneSlide || reduced ? { initial: false as const, animate: { opacity: 1, y: 0, transition: { duration: 0 } } } : { initial: { opacity: 0, y: -8 }, animate: { opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE, delay: Math.min(index, 35) * 0.012 } } })} className={`calendar-grid-cell flex justify-center ${isMini ? "min-h-0 p-0" : "min-h-[23px] p-1"}`} role="gridcell">
          {isMini ? (
            <div className={`flex h-full w-full flex-col items-center justify-center text-xs ${outside ? "text-muted/35" : "text-ink"} ${future ? "opacity-40" : ""}`}>
              <span className={`flex h-6 w-6 items-center justify-center ${isSameDay(day, selectedDate ?? today) ? "max-sm:text-purple max-sm:font-semibold" : ""}`}>{format(day, "d")}</span>
              {dots}
            </div>
          ) : (
            <button type="button" aria-label={format(day, "d MMMM yyyy")} aria-pressed={selected} disabled={future} onClick={() => onDateSelect?.(day)} onMouseEnter={() => setHoveredDate(day)} onFocus={() => setHoveredDate(day)} className={`group relative flex min-h-[19px] h-full w-full flex-col items-center justify-start rounded-lg pt-2 text-xs transition sm:text-sm ${selected ? "font-semibold text-ink" : "text-ink"} ${outside ? "text-muted/35" : ""} ${future ? "cursor-not-allowed opacity-35" : ""}`}>
              <span className={`flex h-8 w-8 items-center justify-center ${isSameDay(day, selectedDate ?? today) ? "max-sm:text-purple max-sm:font-semibold" : ""}`}>{format(day, "d")}</span>
              {dots}
            </button>
          )}
        </motion.div>;
      })}
      {showMarkers && !isMini && indicatorIndex >= 0 && isSameMonth(indicatorDate, month) && !indicatorHasEntry && <span aria-hidden="true" className="pointer-events-none absolute h-1 w-1 rounded-full bg-purple max-sm:hidden sm:h-1.5 sm:w-1.5 transition-all duration-500 ease-out will-change-[left,top]" style={{ left: `${((indicatorColumn + 0.5) / 7) * 100}%`, top: `calc(var(--calendar-header-height, ${headerHeight}px) + ${indicatorRow} * var(--calendar-row-height, ${rowHeight}px) + var(--calendar-marker-offset, 48px))`, transform: "translateX(-50%)" }} />}
    </motion.div>
    </div>
    </div>}
  </div></PresenceContext.Provider>;
}

export function CalendarField({ name = "measuredAt", initial }: { name?: string; initial?: string }) {
  const initialDate = initial ? new Date(`${initial}T12:00:00`) : startOfToday();
  const [value, setValue] = useState<Date | undefined>(initialDate);
  const [draft, setDraft] = useState<Date | undefined>(initialDate);
  const [month, setMonth] = useState(initialDate);
  const [hoveredDay, setHoveredDay] = useState<Date | undefined>();
  const [open, setOpen] = useState(false);
  const days = calendarDays(month);
  const today = startOfToday();

  function choose(next: Date) {
    if (isAfter(next, today)) return;
    setDraft(next);
    setValue(next);
    setMonth(next);
    setHoveredDay(undefined);
    setOpen(false);
  }

  function toggle() {
    setDraft(value);
    setMonth(value ?? startOfToday());
    setOpen((current) => !current);
  }

  return <div className="relative">
    <input type="hidden" name={name} value={value ? format(value, "yyyy-MM-dd") : ""} />
    <button type="button" onClick={toggle} className="frost-subcard flex h-11 w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm text-ink outline-none transition hover:border-purple focus:border-purple focus:ring-2 focus:ring-purple/15">
      <svg aria-hidden="true" className="h-4 w-4 shrink-0 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><rect width="15" height="15" x="4.5" y="5.5" rx="2" /><path strokeLinecap="round" d="M8 3.5v4M16 3.5v4M4.5 10h15" /></svg>
      <span>{value ? format(value, "d MMM yyyy") : "Choose a date"}</span>
    </button>
    {open && <div className="calendar-popover absolute left-0 right-0 z-30 mt-2 w-full rounded-2xl border border-line p-4">
      <div className="relative flex h-8 items-center justify-center text-xs font-semibold text-ink">
        <button type="button" aria-label="Previous month" onClick={() => setMonth((current) => subMonths(current, 1))} className="absolute left-0 inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition hover:bg-purple/10 hover:text-ink"><svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" /></svg></button>
        <span>{format(month, "MMMM yyyy")}</span>
        <button type="button" aria-label="Next month" disabled={!isAfter(today, endOfMonth(month))} onClick={() => setMonth((current) => addMonths(current, 1))} className="absolute right-0 inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition hover:bg-purple/10 hover:text-ink disabled:pointer-events-none disabled:opacity-30"><svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" /></svg></button>
      </div>
      <div className="relative mt-5 grid grid-cols-7 text-center" role="grid" aria-label={format(month, "MMMM yyyy")}>
        {weekdays.map((weekday) => <div key={weekday} className="flex h-8 items-center justify-center p-1 text-[10px] font-medium text-muted" role="columnheader">{weekday}</div>)}
        {days.map((day) => {
          const selected = draft ? isSameDay(day, draft) : false;
          const outside = !isSameMonth(day, month);
          if (outside) return <div key={day.toISOString()} role="gridcell" aria-disabled="true" />;
          const future = isAfter(day, today);
          return <div key={day.toISOString()} className="flex h-8 justify-center p-0" role="gridcell">
            <button type="button" aria-label={format(day, "d MMMM yyyy")} aria-pressed={selected} disabled={future} onClick={() => choose(day)} onMouseEnter={() => setHoveredDay(day)} onMouseLeave={() => setHoveredDay(undefined)} onFocus={() => setHoveredDay(day)} onBlur={() => setHoveredDay(undefined)} className={`relative mx-auto flex h-8 w-8 flex-col items-center justify-center rounded-full text-xs transition ${selected ? "font-semibold text-ink" : "text-ink"} ${outside ? "text-muted/40" : ""} ${future ? "cursor-not-allowed opacity-40" : ""}`}>
              <span className={selected ? "max-sm:text-purple max-sm:font-semibold" : ""}>{format(day, "d")}</span>
            </button>
          </div>;
        })}
        {(() => {
          const indicatorDay = hoveredDay ?? draft;
          const indicatorIndex = indicatorDay ? days.findIndex((day) => isSameDay(day, indicatorDay)) : -1;
          if (!indicatorDay || indicatorIndex < 0 || !isSameMonth(indicatorDay, month)) return null;
          const column = indicatorIndex % 7;
          const row = Math.floor(indicatorIndex / 7);
          return <span aria-hidden="true" className="pointer-events-none absolute h-1 w-1 rounded-full bg-purple max-sm:hidden transition-[left,top] duration-200 ease-out" style={{ left: `${((column + 0.5) / 7) * 100}%`, top: `${32 + row * 32 + 25}px`, transform: "translateX(-50%)" }} />;
        })()}
      </div>
    </div>}
  </div>;
}

"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { addMonths, endOfMonth, format, isAfter, startOfMonth, startOfToday, subMonths } from "date-fns";
import { Calendar } from "./calendar";

export const GLASS_CELL_INPUT_CLASS =
  "w-full border-0 bg-transparent px-2 py-1 font-sans text-sm tabular-nums text-ink outline-none placeholder:text-muted/55 focus:placeholder:opacity-0";

const SET_FIELDS = {
  weight: { label: "weight in kg", unit: "kg", step: "any", inputMode: "decimal" },
  reps: { label: "repetitions", unit: "reps", step: "1", inputMode: "numeric" },
  rir: { label: "reps in reserve", unit: "RIR", step: "any", inputMode: "decimal", max: "5" },
} as const;

type SetField = keyof typeof SET_FIELDS;

// Shared by the editable and read-only set cells so their sizes cannot drift apart.
const SET_ROW_CLASS = "flex min-h-11 items-center justify-center gap-1 min-[1281px]:justify-end";
const SET_UNIT_CLASS = "-ml-px mt-1 text-[10px] text-muted";

/** One logged value of a set, read-only. */
export function GlassSetValue({ field, value, weightUnit }: { field: SetField; value?: number; weightUnit?: string }) {
  return (
    <td className="px-1 py-2.5 sm:px-2">
      {value != null && (
        <div className={SET_ROW_CLASS}>
          <span className="font-sans text-lg tabular-nums text-ink">{value}</span>
          <span className={SET_UNIT_CLASS}>{field === "weight" && weightUnit ? weightUnit : SET_FIELDS[field].unit}</span>
        </div>
      )}
    </td>
  );
}

/** The input cells of one set row, shared by the log session, edit session and dashboard logger. */
export function GlassSetCells({ label, values, onChange, disabled, placeholders, weightUnit }: {
  label: string;
  /** Only the fields given get a cell. */
  values: Partial<Record<SetField, string>>;
  onChange: (change: Partial<Record<SetField, string>>) => void;
  disabled?: boolean;
  /** Replaces the default kg / reps hint. */
  placeholders?: Partial<Record<SetField, string>>;
  /** Replaces "kg" on the weight cell, e.g. "plates" for plate-stacked machines. */
  weightUnit?: string;
}) {
  return (Object.keys(SET_FIELDS) as SetField[]).filter((field) => values[field] !== undefined).map((field) => {
    const { label: defaultLabel, unit: defaultUnit, ...input } = SET_FIELDS[field];
    const unit = field === "weight" && weightUnit ? weightUnit : defaultUnit;
    const fieldLabel = field === "weight" && weightUnit ? `weight in ${weightUnit}` : defaultLabel;
    const hint = placeholders?.[field] ?? "0";
    return (
      <td key={field} className="px-1 py-2.5 sm:px-2">
        {/* The label makes the unit and the space around the box focus the input too. */}
        <label className={cn(SET_ROW_CLASS, "cursor-text")}>
          <input
            {...input}
            type="number"
            min="0"
            aria-label={`${label} ${fieldLabel}`}
            value={values[field]}
            disabled={disabled}
            placeholder={hint}
            // Sized to its text so the number and unit sit together in the middle; needs !px-0 or the padding hides short values.
            style={{ width: `${Math.max(1, (values[field] || hint).length) + 0.5}ch` }}
            className={cn(GLASS_CELL_INPUT_CLASS, "shrink-0 !px-0 !text-lg text-right [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none")}
            onChange={(event) => onChange({ [field]: event.target.value })}
          />
          <span aria-hidden="true" className={SET_UNIT_CLASS}>{unit}</span>
        </label>
      </td>
    );
  });
}

/**
 * Keeps enough trailing scroll padding below the last card so jumping to any
 * sidebar section can scroll that card cleanly to the top of the container.
 */
export function useScrollBottomSpace(
  scrollTarget: RefObject<HTMLElement | null> | string,
  itemSelector: string,
  dependency?: unknown
) {
  const [bottomSpace, setBottomSpace] = useState(0);

  useEffect(() => {
    const scrollPane =
      typeof scrollTarget === "string"
        ? document.querySelector<HTMLElement>(scrollTarget)
        : scrollTarget.current;
    if (!scrollPane) return;

    const updateBottomSpace = () => {
      const lastItem = scrollPane.querySelector<HTMLElement>(itemSelector);
      if (lastItem) {
        setBottomSpace(Math.max(0, scrollPane.clientHeight - lastItem.offsetHeight));
      }
    };

    updateBottomSpace();
    const resizeObserver = new ResizeObserver(updateBottomSpace);
    resizeObserver.observe(scrollPane);
    return () => resizeObserver.disconnect();
  }, [scrollTarget, itemSelector, dependency]);

  return bottomSpace;
}

/**
 * Snaps partially clipped cards cleanly back into view or past the top edge
 * after scrolling settles, picking whichever boundary is closer.
 */
export function useCardScrollSnap(
  scrollRef: RefObject<HTMLElement | null>,
  cardSelector = ".workout-table-card",
  dependency?: unknown
) {
  useEffect(() => {
    const scrollPane = scrollRef.current;
    if (!scrollPane) return;

    let idleTimer: number | null = null;
    let snapFrame: number | null = null;
    let isAutoSnapping = false;
    let isPointerDown = false;
    let isTouchActive = false;
    let lastScrollTop = scrollPane.scrollTop;
    let lastWheelAt = 0;

    const clearIdleTimer = () => {
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
        idleTimer = null;
      }
    };

    const stopSnapAnimation = () => {
      if (snapFrame !== null) {
        window.cancelAnimationFrame(snapFrame);
        snapFrame = null;
      }
      isAutoSnapping = false;
    };

    const animateSpringSnap = (targetTop: number, maxScroll: number) => {
      stopSnapAnimation();
      isAutoSnapping = true;

      let position = scrollPane.scrollTop;
      let velocity = 0;
      let lastTime = performance.now();
      const stiffness = 1400;
      const damping = 2 * Math.sqrt(stiffness); // critically damped: settles without bouncing past the row

      const step = (now: number) => {
        if (!isAutoSnapping) return;
        const dt = Math.min(0.032, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        // Two substeps keep high-stiffness spring integration crisp on 60Hz displays.
        const subDt = dt * 0.5;
        for (let s = 0; s < 2; s++) {
          const force = (targetTop - position) * stiffness;
          const acceleration = force - velocity * damping;
          velocity += acceleration * subDt;
          position += velocity * subDt;
        }

        const clamped = Math.min(maxScroll, Math.max(0, position));
        if (clamped !== position) {
          position = clamped;
          velocity = 0;
        }
        scrollPane.scrollTop = clamped;

        if (Math.abs(targetTop - clamped) < 0.5 && Math.abs(velocity) < 14) {
          scrollPane.scrollTop = targetTop;
          lastScrollTop = targetTop;
          snapFrame = null;
          window.requestAnimationFrame(() => {
            isAutoSnapping = false;
          });
          return;
        }

        snapFrame = window.requestAnimationFrame(step);
      };

      snapFrame = window.requestAnimationFrame(step);
    };

    const snapClosestCard = () => {
      if (
        scrollPane.dataset.programmaticScroll === "true" ||
        isAutoSnapping ||
        isPointerDown ||
        isTouchActive
      ) {
        return;
      }

      const cards = Array.from(scrollPane.querySelectorAll<HTMLElement>(cardSelector)).filter(
        (card) => !card.classList.contains("hidden")
      );
      if (cards.length === 0) return;

      const paneTop = scrollPane.getBoundingClientRect().top;
      const maxScroll = Math.max(0, scrollPane.scrollHeight - scrollPane.clientHeight);
      let delta: number | null = null;

      for (let i = 0; i < cards.length; i++) {
        const rect = cards[i].getBoundingClientRect();
        // Partially cut off at the top edge: snap this card to the top or finish passing it.
        if (rect.top < paneTop - 2 && rect.bottom > paneTop + 2) {
          const distToCardTop = paneTop - rect.top;
          const nextRect = cards[i + 1]?.getBoundingClientRect();
          const distToNextTop = nextRect ? nextRect.top - paneTop : rect.bottom - paneTop;
          delta = distToCardTop <= distToNextTop ? -distToCardTop : distToNextTop;
          break;
        }
      }

      // If scrolling stopped in the inter-card gap right above the top visible card, align that card.
      if (delta === null && scrollPane.scrollTop > 2) {
        for (let i = 0; i < cards.length; i++) {
          const rect = cards[i].getBoundingClientRect();
          const prevRect = cards[i - 1]?.getBoundingClientRect();
          if (rect.top > paneTop + 2 && prevRect && prevRect.bottom <= paneTop + 2) {
            const distToPrevTop = paneTop - prevRect.top;
            const distToCurrentTop = rect.top - paneTop;
            delta = distToCurrentTop <= distToPrevTop ? distToCurrentTop : -distToPrevTop;
            break;
          }
        }
      }

      if (delta === null || Math.abs(delta) < 2) return;

      const targetTop = Math.min(maxScroll, Math.max(0, scrollPane.scrollTop + delta));
      if (Math.abs(targetTop - scrollPane.scrollTop) < 2) return;

      animateSpringSnap(targetTop, maxScroll);
    };

    const scheduleSnap = () => {
      if (scrollPane.dataset.programmaticScroll === "true" || isAutoSnapping) return;

      const currentTop = scrollPane.scrollTop;
      const stepDelta = Math.abs(currentTop - lastScrollTop);
      lastScrollTop = currentTop;

      if (isPointerDown || isTouchActive) return;

      // Don't wait out Chrome's slow momentum tail once wheel velocity has dropped off.
      if (stepDelta > 0 && stepDelta <= 1.5 && performance.now() - lastWheelAt > 55) {
        clearIdleTimer();
        snapClosestCard();
        return;
      }

      clearIdleTimer();
      idleTimer = window.setTimeout(snapClosestCard, 20);
    };

    const handleWheel = () => {
      lastWheelAt = performance.now();
      stopSnapAnimation();
      clearIdleTimer();
    };

    const handleTouchStart = () => {
      isTouchActive = true;
      stopSnapAnimation();
      clearIdleTimer();
    };

    const handleTouchEnd = () => {
      isTouchActive = false;
      clearIdleTimer();
      idleTimer = window.setTimeout(snapClosestCard, 20);
    };

    const handlePointerDown = () => {
      isPointerDown = true;
      stopSnapAnimation();
      clearIdleTimer();
    };

    const handlePointerUp = () => {
      if (!isPointerDown) return;
      isPointerDown = false;
      clearIdleTimer();
      idleTimer = window.setTimeout(snapClosestCard, 20);
    };

    const handleScrollEnd = () => {
      if (scrollPane.dataset.programmaticScroll === "true" || isAutoSnapping) return;
      clearIdleTimer();
      snapClosestCard();
    };

    scrollPane.addEventListener("scroll", scheduleSnap, { passive: true });
    scrollPane.addEventListener("scrollend", handleScrollEnd, { passive: true });
    scrollPane.addEventListener("wheel", handleWheel, { passive: true });
    scrollPane.addEventListener("touchstart", handleTouchStart, { passive: true });
    scrollPane.addEventListener("touchend", handleTouchEnd, { passive: true });
    scrollPane.addEventListener("touchcancel", handleTouchEnd, { passive: true });
    scrollPane.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("pointerup", handlePointerUp, { passive: true });
    window.addEventListener("pointercancel", handlePointerUp, { passive: true });

    return () => {
      clearIdleTimer();
      stopSnapAnimation();
      scrollPane.removeEventListener("scroll", scheduleSnap);
      scrollPane.removeEventListener("scrollend", handleScrollEnd);
      scrollPane.removeEventListener("wheel", handleWheel);
      scrollPane.removeEventListener("touchstart", handleTouchStart);
      scrollPane.removeEventListener("touchend", handleTouchEnd);
      scrollPane.removeEventListener("touchcancel", handleTouchEnd);
      scrollPane.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [scrollRef, cardSelector, dependency]);
}

/**
 * Shared frosted glass table card used across workout logging, workout history
 * detail, and body measurements.
 */
export function GlassTableCard({
  id,
  columns,
  active = false,
  onSelect,
  className,
  tableClassName,
  style,
  footer,
  divided = true,
  children,
}: {
  /** Hairlines between rows; the workout log and edit tables turn them off. */
  divided?: boolean;
  id?: string;
  columns: number;
  active?: boolean;
  onSelect?: () => void;
  className?: string;
  tableClassName?: string;
  style?: CSSProperties;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const columnWidthFor = (index: number) => {
    if (columns === 3) {
      return index === 0 ? "w-[44%] min-[1281px]:w-1/3" : "w-[28%] min-[1281px]:w-1/3";
    }
    if (columns === 4) return index === 0 ? "w-[38%] min-[1281px]:w-1/4" : "w-[20.666%] min-[1281px]:w-1/4";
    if (columns === 5) return "w-1/5";
    return undefined;
  };

  return (
    <section
      id={id}
      style={style}
      onClick={onSelect}
      onFocusCapture={onSelect}
      className={cn(
        "workout-table-card w-full overflow-hidden rounded-[1.5rem] transition duration-300 ease-out hover:border-purple/40",
        active && "border-purple/50",
        className
      )}
    >
      <div className="w-full overflow-x-auto">
        <table className={cn("w-full table-fixed border-collapse text-sm", tableClassName)}>
          <colgroup>
            {Array.from({ length: columns }, (_, index) => (
              <col key={index} className={columnWidthFor(index)} />
            ))}
          </colgroup>
          <tbody className={divided ? "divide-y divide-line/55" : undefined}>{children}</tbody>
        </table>
      </div>
      {footer}
    </section>
  );
}

/** Shared hairline-divided row with consistent hover reveal across glass tables. */
export function GlassTableRow({
  children,
  comfortable = false,
  className,
}: {
  children: ReactNode;
  comfortable?: boolean;
  className?: string;
}) {
  return (
    <tr
      className={cn(
        "frost-table-row transition-colors duration-300 ease-out",
        comfortable && "h-[58px]",
        className
      )}
    >
      {children}
    </tr>
  );
}

export function GlassExerciseLabel({ name, first, style }: { name: string; first: boolean; style: CSSProperties }) {
  return (
    <div className="workout-exercise-label sm:hidden [&>.workout-card-connector]:h-6 [&>.workout-card-connector:last-child]:h-2" style={style}>
      {!first && <GlassTableConnector />}
      <div className="workout-exercise-pill flex justify-center px-3">
        <span className="frost-pill rounded-full px-3 py-1 text-center text-xs font-medium text-ink">{name}</span>
      </div>
      <GlassTableConnector />
    </div>
  );
}

export function GlassDatePill({ date, title, actions, onDateSelect, workoutDates = [], label, align = "center", navbarActions = false }: {
  date: Date;
  title: string;
  actions: ReactNode;
  onDateSelect?: (date: Date) => void;
  workoutDates?: Date[];
  label?: string;
  align?: "center" | "end";
  navbarActions?: boolean;
}) {
  const [panel, setPanel] = useState<"actions" | "calendar">("actions");
  const [open, setOpen] = useState(false);
  const [returningFromCalendar, setReturningFromCalendar] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => startOfMonth(date));
  const [calendarDirection, setCalendarDirection] = useState<"stack" | "next" | "previous">("stack");
  const reduced = useReducedMotion();
  const [labelWidth, setLabelWidth] = useState<number>();
  const panelId = useId();
  const calendarSwipeStart = useRef<number | null>(null);
  const dateControlRef = useRef<HTMLDivElement>(null);
  const pillButtonRef = useRef<HTMLButtonElement>(null);
  const labelMeasureRef = useRef<HTMLSpanElement>(null);

  const showCalendarHeader = open && panel === "calendar";
  useEffect(() => {
    const close = () => setOpen(false);
    window.dispatchEvent(new CustomEvent("form:date-picker-state",{detail:showCalendarHeader}));
    window.addEventListener("form:close-date-picker",close);
    return () => {window.removeEventListener("form:close-date-picker",close);window.dispatchEvent(new CustomEvent("form:date-picker-state",{detail:false}));};
  },[showCalendarHeader]);
  const pillMode = !open ? "date" : panel === "calendar" ? "month" : "actions";
  const datePillVisible = !open || panel === "calendar";
  const dateLabel = label ?? format(date, "EEEE, d MMMM yyyy");
  const monthLabel = format(calendarMonth, "MMMM yyyy");
  const activeLabel = datePillVisible ? dateLabel : pillMode === "actions" ? "" : monthLabel;
  const canGoForward = isAfter(startOfToday(), endOfMonth(calendarMonth));

  useLayoutEffect(() => {
    if (pillMode === "actions") {
      setLabelWidth(30);
      return;
    }
    const el = labelMeasureRef.current;
    if (!el) return;
    const updateWidth = () => {
      const nextWidth = el.getBoundingClientRect().width;
      if (nextWidth > 0) setLabelWidth(Math.ceil(nextWidth));
    };
    updateWidth();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeLabel, pillMode]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-date-picker-close]")) return;
      if (event.target instanceof Node && !dateControlRef.current?.contains(event.target)) {
        setOpen(false);
        if (navbarActions && panel === "calendar") {
          window.setTimeout(() => window.dispatchEvent(new Event("form:date-picker-selected")), 240);
        }
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        pillButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, navbarActions, panel]);

  return (
    <div className="sm:hidden">
      <div ref={dateControlRef} data-date-actions-open={open} className="relative z-20 flex flex-col items-center">
        <div className={cn("relative z-10 flex max-w-full items-center justify-center", align === "end" && "self-end")}>
          <div
            aria-hidden={!showCalendarHeader}
            inert={!showCalendarHeader}
            className={cn("glass-date-nav-slot glass-date-nav-slot-prev", showCalendarHeader && "is-visible")}
          >
            <button
              type="button"
              aria-label="Previous month"
              tabIndex={showCalendarHeader ? 0 : -1}
              onClick={() => {
                setCalendarDirection("previous");
                setCalendarMonth((current) => subMonths(current, 1));
              }}
              className="frost-pill inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:text-ink"
            >
              <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" />
              </svg>
            </button>
          </div>
          <button
            ref={pillButtonRef}
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={pillMode === "actions" ? "Close actions" : label ? `${title}: ${label}` : undefined}
            onClick={() => {
              if (navbarActions) {setOpen(false);return;}
              if (!open) {
                setReturningFromCalendar(false);
                setPanel("actions");
                setCalendarMonth(startOfMonth(date));
                setCalendarDirection("stack");
                setOpen(true);
              } else if (panel === "calendar") {
                setReturningFromCalendar(true);
                setPanel("actions");
              } else {
                setOpen(false);
              }
            }}
            className="frost-pill relative inline-flex h-8 max-w-full items-center justify-center overflow-hidden rounded-full p-0 text-xs font-medium text-ink"
          >
            <span
              ref={labelMeasureRef}
              aria-hidden="true"
              className="pointer-events-none invisible absolute left-0 top-0 w-max whitespace-nowrap px-4"
            >
              {activeLabel}
            </span>
            <span
              className="glass-date-pill-track relative inline-flex h-[30px] max-w-full items-center justify-center overflow-hidden align-middle"
              style={labelWidth != null ? { width: `${labelWidth}px` } : undefined}
            >
              <span
                aria-hidden={!datePillVisible}
                className={cn(
                  "glass-date-pill-label whitespace-nowrap px-4",
                  datePillVisible ? "relative" : "is-hidden pointer-events-none absolute inset-0 flex items-center justify-center"
                )}
              >
                {label ? dateLabel : <time dateTime={format(date, "yyyy-MM-dd")}>{dateLabel}</time>}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "glass-date-pill-label flex h-[30px] w-[30px] items-center justify-center",
                  pillMode === "actions" ? "relative" : "is-hidden pointer-events-none absolute inset-0 mx-auto"
                )}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </span>
              <span
                aria-hidden={pillMode !== "month" || datePillVisible}
                className={cn(
                  "glass-date-pill-label whitespace-nowrap px-4",
                  pillMode === "month" && !datePillVisible ? "relative" : "is-hidden pointer-events-none absolute inset-0 flex items-center justify-center"
                )}
              >
                <motion.span
                  key={format(calendarMonth, "yyyy-MM")}
                  className="inline-block"
                  initial={calendarDirection !== "stack" && !reduced ? { opacity: 0.25, x: calendarDirection === "next" ? 10 : -10 } : false}
                  animate={{ opacity: 1, x: 0, transition: { duration: reduced ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] } }}
                >
                  {monthLabel}
                </motion.span>
              </span>
            </span>
          </button>
          <div
            aria-hidden={!showCalendarHeader}
            inert={!showCalendarHeader}
            className={cn("glass-date-nav-slot glass-date-nav-slot-next", showCalendarHeader && "is-visible")}
          >
            <button
              type="button"
              aria-label="Next month"
              tabIndex={showCalendarHeader ? 0 : -1}
              disabled={!canGoForward}
              onClick={() => {
                setCalendarDirection("next");
                setCalendarMonth((current) => addMonths(current, 1));
              }}
              className="frost-pill inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:text-ink disabled:pointer-events-none disabled:opacity-30"
            >
              <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </div>
        </div>
        <div id={panelId} aria-hidden={!open} inert={!open}
          style={align === "end" ? { transformOrigin: "calc(100% - 2.5rem) top" } : undefined}
          className={cn(
            "glass-date-action-panel absolute top-full mt-2 max-w-full",
            align === "end"
              ? "left-[max(50%,calc(100%_-_5.5rem))]"
              : "left-1/2",
            panel === "calendar" ? "w-[25rem]" : "w-44"
          )}>
          {panel === "calendar" ? (
            <div role="group" aria-label="Choose date" className="glass-date-calendar-panel mobile-date-floating-panel max-h-[calc(100dvh-8rem)] overflow-y-auto p-4">
              <p className="mb-3 text-center text-sm font-semibold tracking-tight">{format(calendarMonth, "MMMM yyyy")}</p>
              <div
                onTouchStart={(event) => {calendarSwipeStart.current = event.touches[0]?.clientX ?? null;}}
                onTouchEnd={(event) => {
                  const start = calendarSwipeStart.current;
                  calendarSwipeStart.current = null;
                  if (start === null) return;
                  const dx = (event.changedTouches[0]?.clientX ?? start) - start;
                  if (Math.abs(dx) < 55) return;
                  if (dx < 0 && !canGoForward) return;
                  setCalendarDirection(dx < 0 ? "next" : "previous");
                  setCalendarMonth((current) => dx < 0 ? addMonths(current, 1) : subMonths(current, 1));
                }}
                onTouchCancel={() => {calendarSwipeStart.current = null;}}
              >
                <Calendar
                  month={calendarMonth}
                  selectedDate={navbarActions ? undefined : date}
                  workoutDates={navbarActions ? [] : workoutDates}
                  showMarkers={!navbarActions}
                  hideHeader
                  monthTransition={calendarDirection}
                  onDateSelect={(nextDate) => {
                    onDateSelect?.(nextDate);
                    setReturningFromCalendar(true);
                    setPanel("actions");
                    window.dispatchEvent(new Event("form:date-picker-selected"));
                    setOpen(false);
                  }}
                />
              </div>
            </div>
          ) : (
            <div role="group" aria-label={title} className={cn("frost-card grid gap-2 rounded-2xl p-3 [&>a]:justify-center [&>a]:text-center", returningFromCalendar && "glass-date-actions-return")}
              onClick={(event) => {
                if (!(event.target instanceof Element)) return;
                if (onDateSelect && event.target.closest("[data-open-date-picker]")) {
                  setReturningFromCalendar(false);
                  setCalendarMonth(startOfMonth(date));
                  setCalendarDirection("stack");
                  setPanel("calendar");
                } else if (event.target.closest("button:enabled, a[href]")) {
                  window.requestAnimationFrame(() => {
                    setOpen(false);
                    if (label) pillButtonRef.current?.focus();
                  });
                }
              }}>
              {actions}
            </div>
          )}
        </div>
      </div>
      {!label && <div className="[&>.workout-card-connector]:h-6"><GlassTableConnector /></div>}
    </div>
  );
}


/** Spacing between stacked glass exercise cards. */
export function GlassTableConnector() {
  return <div aria-hidden="true" className="workout-card-connector h-12 shrink-0" />;
}

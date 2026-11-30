"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import type { WorkoutSessionRecord, MeasurementRecord } from "@/types";
import { Clock, Layers, TrendingUp, CheckCircle2, ChevronRight, Clipboard, Dumbbell, RulerDimensionLine, ChevronDown } from "lucide-react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import type { Route } from "next";

export type HistoryRecordBase = { id: string };

export type HistoryTimelineProps<T extends HistoryRecordBase> = {
  title: string;
  ctaLabel: string;
  ctaHref: string;
  emptyTitle: string;
  emptyMessage: string;
  emptyDesktopMessage: string;
  onViewCalendar: () => void;
  loadItems: () => Promise<T[]>;
  deleteItem: (id: string) => Promise<void>;
  deleteConfirmMessage: string;
  monthNavAriaLabel: string;
  itemIcon?: "workout" | "measurement";
  refreshKey?: number;
  getDate: (item: T) => string;
  getSummary: (item: T) => string;
  getViewHref?: (item: T) => string;
  getMobileEditHref?: (item: T) => string;
  getAction: (item: T) => { label: string; href: string };
};

/**
 * Shared timeline layout for dated record histories (loading, empty state,
 * month filtering with indicator, and dotted chronological timeline).
 */
export function HistoryTimeline<T extends HistoryRecordBase>({
  title,
  ctaLabel,
  ctaHref,
  emptyTitle,
  emptyMessage,
  emptyDesktopMessage,
  onViewCalendar,
  loadItems,
  deleteItem,
  deleteConfirmMessage,
  monthNavAriaLabel,
  itemIcon = "workout",
  refreshKey = 0,
  getDate,
  getSummary,
  getAction,
  getViewHref,
  getMobileEditHref,
}: HistoryTimelineProps<T>) {
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const deletedIdRef = useRef<string | null>(null);
  const [split, setSplit] = useState("All");
  const [metric, setMetric] = useState<"bodyWeightKg"|"chestCm"|"waistCm"|"leftArmCm"|"rightArmCm"|"shouldersCm">("bodyWeightKg");
  const [range, setRange] = useState(90);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [inlineConfirm, setInlineConfirm] = useState<string | null>(null);
  const [inlineDeleting, setInlineDeleting] = useState(false);
  const [inlineError, setInlineError] = useState("");
  const expandedPanelRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = expandedPanelRef.current;
    if (!expandedId || !panel) return;
    const scroller = panel.closest<HTMLElement>(".history-scroll");
    if (!scroller) return;
    let frame = 0;
    const started = performance.now();
    const follow = () => {
      const viewportBottom = (window.visualViewport?.offsetTop ?? 0) + (window.visualViewport?.height ?? window.innerHeight);
      const bottom = Math.min(scroller.getBoundingClientRect().bottom, viewportBottom - 96);
      const delta = panel.getBoundingClientRect().bottom + 12 - bottom;
      if (delta > 1) scroller.scrollTop += delta;
      if (performance.now() - started < 500) frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [expandedId, inlineConfirm, inlineError]);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const monthNavRef = useRef<HTMLElement>(null);
  const centeredScrollLeft = useRef(0);
  const [monthStripAway, setMonthStripAway] = useState(false);
  const previousPillPositions = useRef(new Map<HTMLButtonElement, number>());
  const pillAnimations = useRef<Animation[]>([]);
  const [monthOrder, setMonthOrder] = useState<(string | null)[]>([]);
  const [items, setItems] = useState<T[]>([]);
  const [retryCount, setRetryCount] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [requestedMonth, setActiveMonth] = useState<string | null>(null);
  const [transitionMonth, setDisplayedMonth] = useState<string | null>(null);
  const [filterPhase, setFilterPhase] = useState<"idle" | "out" | "in">("idle");

  useEffect(() => {
    let cancelled = false;
    let revealTimer: number | undefined;
    const started = Date.now();
    const finish = (next: T[], failed = false) => {
      const wait = Math.max(0, 650 - (Date.now() - started));
      revealTimer = window.setTimeout(() => {
        if (!cancelled) {
          setItems(next);
          setLoadFailed(failed);
          setLoading(false);
        }
      }, wait);
    };

    setLoading(true);
    loadItems()
      .then(finish)
      .catch(() => finish([], true));

    return () => {
      cancelled = true;
      if (revealTimer != null) window.clearTimeout(revealTimer);
    };
  }, [loadItems, refreshKey, retryCount]);

  async function confirmDelete() {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteItem(pendingDelete);
      deletedIdRef.current = pendingDelete;
      setPendingDelete(null);
    } catch {
      setDeleteError("Could not delete this entry. Please try again.");
      setDeleting(false);
    }
  }

  const groups = useMemo(() => {
    const sorted = [...items].sort(
      (a, b) => new Date(getDate(a)).getTime() - new Date(getDate(b)).getTime()
    );
    return Array.from(
      sorted
        .reduce((map, item) => {
          const date = parseISO(getDate(item));
          const key = format(date, "yyyy-MM");
          const group = map.get(key) ?? {
            key,
            label: format(date, "MMMM yyyy"),
            items: [] as T[],
          };
          group.items.push(item);
          map.set(key, group);
          return map;
        }, new Map<string, { key: string; label: string; items: T[] }>())
        .values()
    );
  }, [items, getDate]);

  const filterableMonths = groups.length > 1 ? groups : [];
  const activeMonth = filterableMonths.some(({ key }) => key === requestedMonth) ? requestedMonth : null;
  const displayedMonth = filterableMonths.some(({ key }) => key === transitionMonth) ? transitionMonth : null;

  useEffect(() => {
    if (requestedMonth !== activeMonth) setActiveMonth(activeMonth);
    if (transitionMonth !== displayedMonth) setDisplayedMonth(displayedMonth);
  }, [activeMonth, displayedMonth, requestedMonth, transitionMonth]);

  useEffect(() => {
    if (displayedMonth === activeMonth) return;
    setFilterPhase("out");
    let idleTimer: number | undefined;
    const timer = window.setTimeout(() => {
      setDisplayedMonth(activeMonth);
      setFilterPhase("in");
      idleTimer = window.setTimeout(() => setFilterPhase("idle"), 260);
    }, 220);
    return () => {
      window.clearTimeout(timer);
      if (idleTimer != null) window.clearTimeout(idleTimer);
    };
  }, [activeMonth, displayedMonth]);

  const monthFilters = [{ key: null, label: "All Months" }, ...filterableMonths];
  const monthKeys = monthFilters.map(({ key }) => key);
  const mobileOrder = monthOrder.filter((key) => monthKeys.includes(key));
  for (const key of monthKeys) {
    if (!mobileOrder.includes(key)) mobileOrder.push(key);
  }
  const centeredIndex = Math.floor(mobileOrder.length / 2);
  const activeIndex = mobileOrder.indexOf(activeMonth);
  if (activeIndex !== -1) {
    [mobileOrder[activeIndex], mobileOrder[centeredIndex]] = [mobileOrder[centeredIndex], mobileOrder[activeIndex]];
  }

  function selectMonth(key: string | null) {
    const nav = monthNavRef.current;
    if (key === activeMonth) {
      if (nav && window.matchMedia("(width < 640px)").matches) {
        nav.scrollLeft = centeredScrollLeft.current;
        setMonthStripAway(false);
      }
      return;
    }
    if (nav && window.matchMedia("(width < 640px)").matches) {
      previousPillPositions.current = new Map(
        Array.from(nav.querySelectorAll("button"), (button) => [button, button.getBoundingClientRect().left])
      );
      setMonthOrder(mobileOrder);
    }
    setActiveMonth(key);
  }

  useLayoutEffect(() => {
    const nav = monthNavRef.current;
    if (!nav) return;

    const centerActiveMonth = () => {
      if (!window.matchMedia("(width < 640px)").matches) return;
      const activePill = nav.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if (!activePill) return;
      nav.scrollLeft = activePill.offsetLeft + (activePill.offsetWidth - nav.clientWidth) / 2;
      centeredScrollLeft.current = nav.scrollLeft;
      setMonthStripAway(false);
    };

    pillAnimations.current.forEach((animation) => animation.cancel());
    centerActiveMonth();
    const previous = previousPillPositions.current;
    previousPillPositions.current = new Map();
    pillAnimations.current = [];
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const [button, before] of previous) {
        const offset = before - button.getBoundingClientRect().left;
        if (Math.abs(offset) < 1) continue;
        pillAnimations.current.push(button.animate(
          [{ transform: `translateX(${offset}px)` }, { transform: "translateX(0)" }],
          { duration: 260, easing: "ease-out" }
        ));
      }
    }
    const observer = new ResizeObserver(centerActiveMonth);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [activeMonth, groups.length, loading]);

  const visibleGroups = displayedMonth
    ? groups.filter((group) => group.key === displayedMonth)
    : groups;

  if (loading) {
    return (
      <div data-mobile-route-loading="true" className="hidden pt-2 text-left sm:block">
        <div className="flex items-center gap-3 text-sm text-muted">
          <span className="h-2 w-2 animate-pulse rounded-full bg-purple" />
          Loading records…
        </div>
      </div>
    );
  }

  const workoutRows = itemIcon === "workout" ? items as unknown as WorkoutSessionRecord[] : [];
  const volume = (w: WorkoutSessionRecord) => w.exercises.reduce((n,e)=>n+e.sets.reduce((s,x)=>s+(x.completed?x.weight*x.repetitions:0),0),0);
  const duration = (w: WorkoutSessionRecord) => { const m = Math.round((Date.parse(w.completedAt ?? "")-Date.parse(w.startedAt))/60000); return Number.isFinite(m)&&m>0&&m<=360?m:0; };
  const selectedRows = workoutRows.filter(w=>split==="All"||w.dayKey.startsWith(split));
  const minutes = selectedRows.reduce((n,w)=>n+duration(w),0);
  const points = (itemIcon==="measurement" ? items as unknown as MeasurementRecord[] : []).filter(m=>m[metric]!=null&&Date.parse(m.measuredAt)>=Date.now()-range*86400000).sort((a,b)=>Date.parse(a.measuredAt)-Date.parse(b.measuredAt));
  const values = points.map(m=>m[metric] as number);
  const low = Math.min(...values)-1, high = Math.max(...values)+1;
  const coords = values.map((v,i)=>[12+i*296/Math.max(1,values.length-1),12+(high-v)*100/(high-low)]);
  const delta = values.length>1?values[values.length-1]-values[0]:null;
  const header = (
    <div className="history-header mb-1 flex flex-wrap max-sm:sr-only items-center justify-between gap-4">
      <h2 className="text-xl font-medium">{title}</h2>
      <Link
        href={ctaHref as Route}
        className="card-btn hidden h-10 sm:inline-flex items-center justify-center rounded-xl px-4 text-sm font-medium"
      >
        {ctaLabel}
      </Link>
    </div>
  );

  if (loadFailed || groups.length === 0) {
    const EmptyIcon = itemIcon === "measurement" ? RulerDimensionLine : Clipboard;
    const actionClassName = "inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-purple";

    return (
      <>
        <section className="history-empty-state flex min-h-[calc(100dvh-192px)] w-full flex-col items-center justify-center px-4 py-12 text-center sm:hidden">
          {loadFailed ? (
            <span aria-hidden="true" className="frost-subcard flex size-12 items-center justify-center rounded-2xl text-purple">
              <span className="flex items-end gap-1">
                <span className="h-3 w-1.5 rounded-sm bg-current" />
                <span className="h-4 w-1.5 rounded-sm bg-current opacity-25" />
                <span className="h-6 w-1.5 rounded-sm bg-current opacity-25" />
              </span>
            </span>
          ) : (
            <span className="frost-subcard flex size-12 items-center justify-center rounded-2xl text-purple">
              <EmptyIcon className="size-6" strokeWidth={1.8} aria-hidden="true" />
            </span>
          )}
          <h2 className={`mt-6 font-semibold tracking-tight text-ink ${loadFailed ? "text-lg" : "text-base"}`}>
            {loadFailed ? "Could not load history" : emptyTitle}
          </h2>
          <p className="mt-3 max-w-[18rem] text-[13px] leading-5 text-muted" role={loadFailed ? "alert" : undefined}>
            {loadFailed ? "We couldn’t reach your history. Check your connection and try again." : emptyMessage}
          </p>
          {loadFailed ? (
            <button type="button" className={`card-btn mt-6 ${actionClassName}`} onClick={() => setRetryCount((count) => count + 1)}>
              Try again
            </button>
          ) : (
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <Link href={ctaHref as Route} className={`card-btn ${actionClassName}`}>{ctaLabel}</Link>
              <button
                type="button"
                onClick={onViewCalendar}
                className={`card-btn-secondary ${actionClassName}`}
              >
                View calendar
              </button>
            </div>
          )}
        </section>
        <div className="hidden pt-2 text-left sm:block">
          {header}
          <p className="mt-3 text-sm leading-6 text-muted" role={loadFailed ? "alert" : undefined}>
            {loadFailed ? "Could not load history. Refresh to try again." : emptyDesktopMessage}
          </p>
        </div>
      </>
    );
  }

  return (
    <div className={"history-view pt-2 text-left "+(itemIcon==="workout"?"rd-workout-history":"")}>
      <Dialog.Root open={pendingDelete !== null} onOpenChange={(open) => {
        if (!open && !deleting) setPendingDelete(null);
      }}>
        <Dialog.Portal>
          <Dialog.Overlay className="glass-action-overlay fixed inset-0 z-[70] bg-paper/50 backdrop-blur-lg" />
          <Dialog.Content
            className="glass-action-dialog fixed left-1/2 top-1/2 z-[71] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-3xl p-6 text-left outline-none"
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              cancelDeleteRef.current?.focus();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const deletedId = deletedIdRef.current;
              if (deletedId) {
                deletedIdRef.current = null;
                setItems((current) => current.filter((item) => item.id !== deletedId));
                setDeleting(false);
                monthNavRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
              } else {
                deleteTriggerRef.current?.focus();
              }
            }}
          >
            <Dialog.Title className="text-lg font-semibold text-ink">{deleteConfirmMessage}</Dialog.Title>
            <Dialog.Description className="mt-2 text-sm leading-6 text-muted">
              This removes the entry from your history.
            </Dialog.Description>
            {deleteError && <p role="alert" className="mt-3 text-sm text-negative">{deleteError}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <Dialog.Close asChild>
                <button ref={cancelDeleteRef} type="button" disabled={deleting} className="card-btn-secondary min-h-10 rounded-xl px-4 text-sm font-medium disabled:opacity-60">
                  Cancel
                </button>
              </Dialog.Close>
              <button type="button" disabled={deleting} onClick={() => void confirmDelete()} className="min-h-10 rounded-xl border border-negative/40 bg-negative/15 px-4 text-sm font-medium text-negative hover:bg-negative/25 disabled:opacity-60">
                {deleting ? <span data-mobile-route-loading="true" className="hidden sm:inline">Deleting…</span> : "Confirm"}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {header}
      <div className="rd-history-overview hidden">
      {itemIcon==="workout"?<><div className="rd-filter">{["All","push","pull","legs-a","legs-b"].map(s=><button key={s} aria-pressed={split===s} onClick={()=>setSplit(s)}>{s==="All"?s:({"push":"Push","pull":"Pull","legs-a":"Legs A","legs-b":"Legs B"} as Record<string,string>)[s]}</button>)}</div><div className="rd-card rd-history-stats">{[{Icon:Dumbbell,v:selectedRows.length,l:"Total Workouts"},{Icon:Clock,v:minutes?Math.floor(minutes/60)+"h "+minutes%60+"m":"—",l:"Total Duration"},{Icon:Layers,v:selectedRows.reduce((n,w)=>n+volume(w),0).toLocaleString()+" kg",l:"Total Volume"}].map(({Icon,v,l})=><div key={l}><Icon size={18}/><strong>{v}</strong><p>{l}</p></div>)}</div></>:<><div className="rd-filter">{([["bodyWeightKg","Weight"],["chestCm","Chest"],["waistCm","Waist"],["leftArmCm","L Arm"],["rightArmCm","R Arm"],["shouldersCm","Shoulders"]] as const).map(([k,l])=><button key={k} aria-pressed={metric===k} onClick={()=>setMetric(k)}>{l}</button>)}</div><div className="rd-card"><div className="rd-heading"><h2>Trend over time</h2><select value={range} onChange={e=>setRange(Number(e.target.value))}><option value={30}>1M</option><option value={90}>3M</option><option value={365}>1Y</option></select></div>{values.length?<><svg viewBox="0 0 320 130" width="100%" role="img" aria-label="Measurement trend">{[12,37,62,87,112].map(y=><line key={y} x1="12" x2="308" y1={y} y2={y} stroke="currentColor" opacity=".15" strokeDasharray="3 3"/>)}<polyline points={coords.map(p=>p.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="2"/>{coords.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="3" fill="currentColor"/>)}</svg><div className="rd-history-stats"><div><strong>{values[values.length-1]} {metric==="bodyWeightKg"?"kg":"cm"}</strong><p>Latest</p></div><div><strong>{delta===null?"—":delta.toFixed(1)}</strong><p>Change</p></div></div></>:<p>No measurements in this period.</p>}</div><h2>Entries</h2></>}
      </div>
      <nav ref={monthNavRef} onScroll={(event) => setMonthStripAway(Math.abs(event.currentTarget.scrollLeft - centeredScrollLeft.current) > 1)} aria-label={monthNavAriaLabel} className="history-month-nav relative flex flex-wrap gap-2 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:before:order-first max-sm:before:w-1/2 max-sm:before:shrink-0 max-sm:after:order-last max-sm:after:w-1/2 max-sm:after:shrink-0">
        {monthFilters.map((filter) => {
          const isActive = activeMonth === filter.key;
          return (
            <button
              type="button"
              key={filter.key ?? "all"}
              aria-pressed={isActive}
              onClick={() => selectMonth(filter.key)}
              style={{ "--month-pill-order": mobileOrder.indexOf(filter.key) + 1 } as React.CSSProperties}
              className={`frost-pill rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-200 max-sm:shrink-0 max-sm:whitespace-nowrap max-sm:[order:var(--month-pill-order)] ${
                isActive
                  ? "border-purple/60 text-ink"
                  : "text-muted hover:border-purple/40 hover:text-ink"
              }`}
            >
              {filter.label}
            </button>
          );
        })}
      </nav>
      <div className="history-scroll max-sm:pb-6 max-sm:scroll-pb-6 max-sm:-mx-[22px] min-h-0 flex-1 overflow-y-auto max-sm:px-[22px] sm:-mx-4 sm:mt-3 sm:px-4 sm:pt-2">
        <div
          key={displayedMonth ?? "all"}
          className={`history-timeline history-filter-${filterPhase} relative sm:space-y-12 sm:pl-8 before:absolute max-sm:before:hidden before:bottom-0 before:left-3 before:top-1 before:border-l-2 before:border-dotted before:border-purple/70`}
        >
          {visibleGroups.map((group, groupIndex) => (
            <section
              key={group.key}
              className="relative before:absolute max-sm:before:hidden before:-left-[25px] before:top-2.5 before:h-3 before:w-3 before:rounded-full before:border-2 before:border-purple before:bg-paper"
            >
              {displayedMonth === null && (
                <div aria-hidden="true" className={`mx-auto h-6 w-0 border-l-2 border-dotted border-purple/70 transition-opacity motion-reduce:transition-none sm:hidden ${groupIndex === 0 && monthStripAway ? "opacity-0" : ""}`} />
              )}
              <h3 className={`history-month-heading text-2xl font-medium tracking-tight ${displayedMonth === null ? "max-sm:flex max-sm:justify-center" : "max-sm:sr-only"}`}>
                <span className="frost-pill rounded-full max-sm:px-3.5 max-sm:py-1.5 max-sm:text-xs max-sm:tracking-normal sm:contents">
                  {group.label}
                </span>{itemIcon==="workout"&&<span className="rd-month-count hidden">{group.items.filter(x=>split==="All"||(x as unknown as WorkoutSessionRecord).dayKey.startsWith(split)).length} Workouts</span>}
              </h3>
              <div className="sm:mt-6 sm:space-y-6">
                {group.items.map((item, index) => {
                  const w = itemIcon==="workout" ? item as unknown as WorkoutSessionRecord : null;
                  const previous = w ? workoutRows.filter(x=>x.dayKey===w.dayKey&&Date.parse(x.startedAt)<Date.parse(w.startedAt)).sort((a,b)=>Date.parse(b.startedAt)-Date.parse(a.startedAt))[0] : undefined;
                  const change = w&&previous&&volume(previous)>0 ? (volume(w)/volume(previous)-1)*100 : null;
                  const action = getAction(item);
                  const viewHref = getViewHref?.(item);
                  const mobileEditHref = getMobileEditHref?.(item);
                  return (
                    <article
                      key={item.id}
                      style={{
                        animationDelay: `${130 + Math.min(index, 6) * 45}ms`,
                      }}
                      className={"history-entry-stagger relative "+(itemIcon==="workout"&&split!=="All"&&!(item as unknown as WorkoutSessionRecord).dayKey.startsWith(split)?"rd-filtered-out":"")}
                    >
                      <div aria-hidden="true" className={`mx-auto h-6 w-0 border-l-2 border-dotted border-purple/70 transition-opacity motion-reduce:transition-none sm:hidden ${displayedMonth !== null && index === 0 && monthStripAway ? "opacity-0" : ""}`} />
                      <div className="frost-card relative rounded-2xl p-4 max-sm:pb-7 max-sm:text-center sm:contents">
                        <button type="button" disabled={inlineDeleting} aria-label={"Toggle actions for " + format(parseISO(getDate(item)), "d MMMM yyyy")} aria-expanded={expandedId === item.id} className="absolute inset-0 z-10 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple sm:hidden" onClick={() => { setExpandedId(expandedId === item.id ? null : item.id); setInlineConfirm(null); setInlineError(""); }} />
                        <div className="rd-history-row flex items-start gap-3 max-sm:flex-col max-sm:items-center">
                          <div className="relative shrink-0">
                          <span className="frost-pill flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted">
                            {itemIcon === "measurement" ? (
                              <RulerDimensionLine
                                className="h-3.5 w-3.5"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                            ) : (
                              <Dumbbell
                                className="h-3.5 w-3.5"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                            )}
                          </span>
                          </div>
                          <div className="min-w-0 max-sm:w-full">
                            {w&&<div className="rd-workout-name hidden"><strong>{w.dayKey.startsWith("push")?"Push Day":w.dayKey.startsWith("pull")?"Pull Day":w.dayKey==="legs-a"?"Legs A":"Legs B"}</strong><p>{format(parseISO(getDate(item)), "EEE, MMM d, yyyy")}{duration(w)>0?` · ${duration(w)} min`:""}</p></div>}
                            <p className="rd-original-date text-sm font-medium text-ink">
                              {format(parseISO(getDate(item)), "d MMMM yyyy")}
                            </p>
                            <p className="rd-original-summary mt-2 text-sm leading-6 text-muted">
                              {getSummary(item)}
                            </p>
                            <div className="mt-3 hidden items-center gap-4 sm:flex">
                              {viewHref && (
                                <Link href={viewHref as Route} className="text-xs text-muted transition hover:text-ink">
                                  View
                                </Link>
                              )}
                              <Link
                                href={action.href as Route}
                                className="text-xs text-muted transition hover:text-ink"
                              >
                                {action.label}
                              </Link>
                              {mobileEditHref && (
                                <Link href={mobileEditHref as Route} className="text-xs text-muted transition hover:text-ink sm:hidden">
                                  Edit
                                </Link>
                              )}
                              <button
                                type="button"
                                onClick={(event) => {
                                  deleteTriggerRef.current = event.currentTarget;
                                  setDeleteError("");
                                  setPendingDelete(item.id);
                                }}
                                className="text-xs text-negative transition hover:text-purple"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                          <ChevronRight className="rd-history-chevron hidden" size={18}/>
                        </div>
                        {w&&<div className="rd-workout-metrics hidden"><div><CheckCircle2 size={15}/>{w.exercises.length} Exercises</div><div><Layers size={15}/>{volume(w).toLocaleString()} kg</div><div><TrendingUp size={15}/>{change===null?"—":`${change>=0?"+":""}${change.toFixed(1)}%`}</div><div className="rd-completion">{w.exercises.flatMap(e=>e.sets).map((s,i)=><span key={i} data-done={s.completed}/>)}</div></div>}
                        <div className="absolute bottom-0 left-1/2 z-20 -translate-x-1/2 translate-y-1/2 sm:hidden">
                          <button type="button" disabled={inlineDeleting} aria-expanded={expandedId === item.id} className="frost-pill history-expand-toggle inline-flex items-center gap-1 whitespace-nowrap rounded-full px-4 py-2 text-xs text-ink" onClick={() => { setExpandedId(expandedId === item.id ? null : item.id); setInlineConfirm(null); setInlineError(""); }}>
                            {expandedId === item.id ? "Show Less" : "Show More"} <ChevronDown className={`size-3 transition-transform duration-300 ${expandedId === item.id ? "rotate-180" : ""}`} />
                          </button>
                        </div>
                      </div>
                      <div className={`mt-4 grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none sm:hidden ${expandedId === item.id ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} inert={expandedId !== item.id}>
                        <div className="min-h-0 overflow-hidden">
                          <div aria-hidden="true" className="mx-auto h-5 w-0 border-l-2 border-dotted border-purple/70" />
                          <div ref={expandedId === item.id ? expandedPanelRef : undefined} className="frost-card rounded-2xl p-4 text-left scroll-mb-4">
                            {inlineConfirm === item.id ? <div className="history-inline-content">
                              <p className="text-sm text-ink">{deleteConfirmMessage}</p>
                              <p className="mt-2 text-sm leading-5 text-muted">This will permanently delete this {itemIcon === "measurement" ? "logged measurement" : "logged workout"}. This action cannot be undone.</p>
                              {inlineError && <p role="alert" className="mt-2 text-xs text-negative">{inlineError}</p>}
                              <div className="mt-4 flex justify-end gap-2">
                                <button type="button" disabled={inlineDeleting} className="card-btn-secondary rounded-xl px-4 py-2 text-xs" onClick={() => { setInlineConfirm(null); setInlineError(""); }}>Cancel</button>
                                <button type="button" disabled={inlineDeleting} className="rounded-xl border border-negative/40 bg-negative/15 px-4 py-2 text-xs text-negative" onClick={async () => { if (inlineDeleting) return; setInlineDeleting(true); setInlineError(""); try { await deleteItem(item.id); setItems(current => current.filter(record => record.id !== item.id)); setExpandedId(null); setInlineConfirm(null); } catch { setInlineError("Could not delete this entry. Please try again."); } finally { setInlineDeleting(false); } }}>{inlineDeleting ? "Deleting…" : "Confirm"}</button>
                              </div>
                            </div> : <div className="history-inline-content grid grid-cols-3 gap-2">
                              <Link href={(mobileEditHref ?? action.href) as Route} className="card-btn-secondary flex min-h-11 items-center justify-center rounded-xl px-2 py-3 text-xs">Edit</Link>
                              <Link href={(viewHref ?? action.href) as Route} className="card-btn-secondary flex min-h-11 items-center justify-center rounded-xl px-2 py-3 text-xs">View</Link>
                              <button type="button" className="min-h-11 rounded-xl border border-negative/40 bg-negative/15 px-2 py-3 text-xs text-negative" onClick={() => { setInlineError(""); setInlineConfirm(item.id); }}>Delete</button>
                            </div>}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

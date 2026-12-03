"use client";

import { SyncStatus } from "@/components/sync-status";


import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { ChevronDown, Clipboard, Dumbbell, Plus, RulerDimensionLine } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { notifyRouteNavigation } from "@/lib/route-loader";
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
  minimumLoadingMs?: number;
  isItemPending?: (item: T) => boolean;
  getDate: (item: T) => string;
  getSummary: (item: T) => string;
  getMobileTitle?: (item: T) => string;
  getMobileCollapsedMeta?: (item: T) => string;
  getMobileMeta?: (item: T) => string;
  getMobileDescription?: (item: T) => string;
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
  minimumLoadingMs = 650,
  isItemPending,
  getDate,
  getSummary,
  getMobileTitle,
  getMobileCollapsedMeta,
  getMobileMeta,
  getMobileDescription,
  getAction,
  getViewHref,
  getMobileEditHref,
}: HistoryTimelineProps<T>) {
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const deletedIdRef = useRef<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const historyRouter = useRouter();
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
  useEffect(() => {
    const publish = () => window.dispatchEvent(new CustomEvent("form:history-delete-modal",{detail:{open:pendingDelete !== null,busy:deleting}}));
    const close = () => {if (!deleting) setPendingDelete(null);};
    window.addEventListener("form:close-history-delete-modal",close);
    publish();
    return () => {window.removeEventListener("form:close-history-delete-modal",close);};
  },[pendingDelete,deleting]);
  useEffect(() => () => {window.dispatchEvent(new CustomEvent("form:history-delete-modal",{detail:{open:false,busy:false}}));},[]);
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
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [requestedMonth, setActiveMonth] = useState<string | null>(null);
  const [transitionMonth, setDisplayedMonth] = useState<string | null>(null);
  const [filterPhase, setFilterPhase] = useState<"idle" | "out" | "in">("idle");

  useEffect(() => {
    let cancelled = false;
    let revealTimer: number | undefined;
    const started = Date.now();
    const finish = (next: T[], failed = false, errorMessage = "") => {
      const wait = minimumLoadingMs - (Date.now() - started);
      const reveal = () => {
        if (!cancelled) {
          setItems(next);
          setLoadFailed(failed);
          setLoadError(errorMessage);
          setLoading(false);
        }
      };
      if (wait > 0) revealTimer = window.setTimeout(reveal, wait);
      else reveal();
    };

    setLoading(true);
    loadItems()
      .then((next) => finish(next))
      .catch((error: unknown) => {
        console.error("[FORM] history load failed", error);
        finish([], true, error instanceof Error ? error.message : "Unknown history load error");
      });

    return () => {
      cancelled = true;
      if (revealTimer != null) window.clearTimeout(revealTimer);
    };
  }, [loadItems, minimumLoadingMs, refreshKey, retryCount]);

  async function confirmDelete() {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteItem(pendingDelete);
      deletedIdRef.current = pendingDelete;
      setItems(current => current.filter(item => item.id !== pendingDelete));
      setExpandedId(null);
      setPendingDelete(null);
    } catch {
      setDeleteError("Could not delete this entry. Please try again.");
      setDeleting(false);
    }
  }

  const groups = useMemo(() => {
    const sorted = [...items].sort(
      (a, b) => new Date(getDate(b)).getTime() - new Date(getDate(a)).getTime()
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

  const filterableMonths = groups;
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

  useEffect(() => {
    const detail = { kind: itemIcon, loading, failed: loadFailed, months: groups.map(({key,label}) => ({key,label})), activeMonth, selected: null };
    const publish = () => window.dispatchEvent(new CustomEvent("form:history-context", { detail }));
    const select = (event: Event) => { const key = (event as CustomEvent<string | null>).detail; if (key === null || groups.some(group => group.key === key)) setActiveMonth(key); };
    const remove = (event: Event) => { const id = (event as CustomEvent<string>).detail; if (itemIcon === "workout" && items.some(item => item.id === id)) setPendingDelete(id); };
    const confirmFromNav = async (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (!items.some(item => item.id === id)) return;
      try {
        await deleteItem(id);
        setItems(current => current.filter(record => record.id !== id));
        setExpandedId(current => (current === id ? null : current));
        window.dispatchEvent(new CustomEvent("form:workout-delete-result", { detail: { success: true } }));
      } catch {
        window.dispatchEvent(new CustomEvent("form:workout-delete-result", { detail: { success: false } }));
      }
    };
    const clear = () => {};
    window.addEventListener("form:clear-history-selection",clear);
    window.addEventListener("form:delete-history-record", remove);
    window.addEventListener("form:confirm-history-delete", confirmFromNav);
    window.addEventListener("form:request-history-context", publish);
    window.addEventListener("form:select-history-month", select);
    publish();
    return () => { window.removeEventListener("form:clear-history-selection",clear); window.removeEventListener("form:delete-history-record", remove); window.removeEventListener("form:confirm-history-delete", confirmFromNav); window.removeEventListener("form:request-history-context", publish); window.removeEventListener("form:select-history-month", select); };
  }, [itemIcon, loading, loadFailed, groups, activeMonth, items, deleteItem]);

  const visibleGroups = displayedMonth
    ? groups.filter((group) => group.key === displayedMonth)
    : groups;

  useEffect(() => {
    if (loading) return;
    const visibleIds = new Set(visibleGroups.flatMap((group) => group.items.map((item) => item.id)));
    if (expandedId && visibleIds.has(expandedId)) return;
    const firstId = visibleGroups[0]?.items[0]?.id ?? null;
    if (firstId !== expandedId) setExpandedId(firstId);
  }, [loading, visibleGroups, expandedId]);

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

  const header = (
    <div className="history-header mb-1 flex flex-wrap max-sm:sr-only items-center justify-between gap-4">
      <h2 className="text-xl font-medium">{title}</h2>
      <SyncStatus contextual hidePending={!!isItemPending} />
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
          <SyncStatus contextual hidePending={!!isItemPending} />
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
            {loadFailed ? `We couldn’t reach your history. ${loadError || "Check your connection and try again."}` : emptyMessage}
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
            {loadFailed ? `Could not load history${loadError ? `: ${loadError}` : ". Refresh to try again."}` : emptyDesktopMessage}
          </p>
        </div>
      </>
    );
  }

  return (
    <div className="history-view pt-2 text-left">
      <div className="flex justify-end sm:hidden"><SyncStatus contextual hidePending={!!isItemPending} /></div>
      <Dialog.Root open={pendingDelete !== null} onOpenChange={(open) => {
        if (!open && !deleting) setPendingDelete(null);
      }}>
        <Dialog.Portal>
          <Dialog.Overlay className="history-delete-overlay glass-action-overlay fixed inset-0 z-[70] bg-paper/50 backdrop-blur-lg" />
          <Dialog.Content
            className="history-delete-dialog glass-action-dialog fixed left-1/2 top-1/2 z-[71] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-3xl p-6 text-left outline-none"
            onPointerDownOutside={(event) => {if (event.target instanceof Element && event.target.closest("[data-history-modal-close]")) event.preventDefault();}}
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
      <nav ref={monthNavRef} onScroll={(event) => setMonthStripAway(Math.abs(event.currentTarget.scrollLeft - centeredScrollLeft.current) > 1)} aria-label={monthNavAriaLabel} className={`history-month-nav relative flex flex-wrap gap-2 max-sm:justify-center max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[scrollbar-width:none] ${activeMonth === null ? "max-sm:hidden" : ""}`}>
        {monthFilters.map((filter) => {
          const isActive = activeMonth === filter.key;
          return (
            <button
              type="button"
              key={filter.key ?? "all"}
              aria-pressed={isActive}
              onClick={() => selectMonth(filter.key)}
              style={{ "--month-pill-order": mobileOrder.indexOf(filter.key) + 1 } as React.CSSProperties}
              className={`frost-pill ${!isActive ? "max-sm:hidden" : ""} rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-200 max-sm:shrink-0 max-sm:whitespace-nowrap max-sm:[order:var(--month-pill-order)] ${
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
          key={`${displayedMonth ?? "all"}-mobile`}
          className={`history-timeline history-filter-${filterPhase} pb-24 pt-2 sm:hidden`}
        >
          {visibleGroups.map((group, groupIndex) => {
            const isLastGroup = groupIndex === visibleGroups.length - 1;
            return (
            <section key={group.key} className={`relative pl-5 ${isLastGroup ? "" : "pb-7"}`}>
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute left-[4.75px] top-[11.5px] w-[1.5px] bg-muted/40 ${isLastGroup ? "bottom-2" : "bottom-[-11.5px]"}`}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-[6px] z-10 size-[11px] rounded-full border-[1.5px] border-muted/55 bg-paper"
              />
              <h3 className="text-[16px] font-medium tracking-tight text-ink">
                {group.label}
              </h3>
              <div className="mt-3 space-y-1">
                {group.items.map((item, index) => {
                  const action = getAction(item);
                  const viewHref = getViewHref?.(item);
                  const mobileEditHref = getMobileEditHref?.(item);
                  const isPending = isItemPending?.(item);
                  const isExpanded = expandedId === item.id;
                  const rowTitle = getMobileTitle?.(item) ?? format(parseISO(getDate(item)), "d MMMM yyyy");
                  const rowMeta = getMobileMeta?.(item) ?? getSummary(item);
                  const rowCollapsedMeta = getMobileCollapsedMeta?.(item) ?? rowMeta;
                  const rowDescription = getMobileDescription?.(item) ?? getSummary(item);

                  return (
                    <article
                      key={item.id}
                      style={{ animationDelay: `${30 + Math.min(index, 6) * 18}ms` }}
                      className={`history-entry-stagger rounded-2xl transition-[background-color] duration-[600ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${isExpanded ? "is-expanded bg-[hsl(0deg_0%_83.17%_/_20%)]" : "bg-transparent"}`}
                    >
                      <button
                        type="button"
                        data-no-press
                        aria-expanded={isExpanded}
                        onClick={() => {
                          setExpandedId(item.id);
                        }}
                        className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-ink"
                      >
                        <span className="flex min-w-0 flex-1 items-baseline gap-x-2">
                          <span className="shrink-0 text-[14px] font-medium text-ink">{rowTitle}</span>
                          {rowCollapsedMeta && (
                            <span
                              className={`truncate text-xs text-muted transition-all duration-[420ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${
                                isExpanded ? "translate-y-1 opacity-0" : "translate-y-0 opacity-100"
                              }`}
                            >
                              · {rowCollapsedMeta}
                            </span>
                          )}
                        </span>
                        {isPending && (
                          <span aria-label="Pending sync" className="size-1.5 shrink-0 rounded-full bg-caution" />
                        )}
                        <Plus
                          size={18}
                          strokeWidth={1.8}
                          aria-hidden="true"
                          className={`shrink-0 text-ink transition-transform duration-[600ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${isExpanded ? "rotate-45" : ""}`}
                        />
                      </button>
                      <div
                        className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-[650ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                        inert={!isExpanded}
                      >
                        <div ref={isExpanded ? expandedPanelRef : undefined} className="min-h-0 overflow-hidden px-3.5">
                          <div className="space-y-1 pb-3.5">
                            {rowMeta && (
                              <p
                                className={`text-xs font-medium text-muted transition-all duration-[550ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${
                                  isExpanded ? "translate-y-0 opacity-100 delay-[60ms]" : "-translate-y-2 opacity-0"
                                }`}
                              >
                                {rowMeta}
                              </p>
                            )}
                            <p
                              className={`text-xs leading-5 text-muted/85 transition-all duration-[600ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${
                                isExpanded ? "translate-y-0 opacity-100 delay-[110ms]" : "-translate-y-1.5 opacity-0"
                              }`}
                            >
                              {rowDescription}
                            </p>
                            <div
                              className={`!mt-[15px] flex items-center gap-2 transition-all duration-[600ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${
                                isExpanded ? "translate-y-0 opacity-100 delay-[150ms]" : "-translate-y-1 opacity-0"
                              }`}
                            >
                              <Link
                                href={(viewHref ?? action.href) as Route}
                                onClick={() => notifyRouteNavigation()}
                                className="history-action-btn inline-flex min-h-9 flex-1 items-center justify-center rounded-full bg-muted/18 px-3 text-xs font-medium text-ink"
                              >
                                View
                              </Link>
                              <Link
                                href={(mobileEditHref ?? action.href) as Route}
                                onClick={() => notifyRouteNavigation()}
                                className="history-action-btn inline-flex min-h-9 flex-1 items-center justify-center rounded-full bg-muted/18 px-3 text-xs font-medium text-ink"
                              >
                                Edit
                              </Link>
                              <button
                                type="button"
                                className="history-delete-btn inline-flex min-h-9 flex-1 items-center justify-center rounded-full bg-purple/22 px-3 text-xs font-medium text-negative"
                                onClick={() => {
                                  window.dispatchEvent(
                                    new CustomEvent("form:open-history-delete", {
                                      detail: { id: item.id, message: deleteConfirmMessage },
                                    })
                                  );
                                }}
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
            );
          })}
        </div>
        <div
          key={displayedMonth ?? "all"}
          className={`history-timeline history-filter-${filterPhase} relative hidden sm:block sm:space-y-12 sm:pl-8 before:absolute max-sm:before:hidden before:bottom-0 before:left-3 before:top-1 before:border-l-2 before:border-dotted before:border-purple/70`}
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
                </span>
              </h3>
              <div className="sm:mt-6 sm:space-y-6">
                {group.items.map((item, index) => {
                  const action = getAction(item);
                  const viewHref = getViewHref?.(item);
                  const mobileEditHref = getMobileEditHref?.(item);
                  const isPending = isItemPending?.(item);
                  return (
                    <article
                      key={item.id}
                      style={{
                        animationDelay: `${30 + Math.min(index, 6) * 12}ms`,
                      }}
                      className="history-entry-stagger relative"
                    >
                      <div aria-hidden="true" className={`mx-auto h-6 w-0 border-l-2 border-dotted border-purple/70 transition-opacity motion-reduce:transition-none sm:hidden ${displayedMonth !== null && index === 0 && monthStripAway ? "opacity-0" : ""}`} />
                      <div className={`frost-card relative rounded-2xl p-4 ${itemIcon === "workout" ? "max-sm:pb-4" : "max-sm:pb-7"} max-sm:text-center ${isPending ? "history-pending-card sm:pr-28" : "sm:contents"}`}>
                        {isPending && (
                          <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full border border-caution/30 bg-caution/10 px-2 py-1 text-[10px] font-medium leading-none text-caution">
                            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                            Pending
                          </span>
                        )}
                        <button type="button" disabled={inlineDeleting} aria-label={"Toggle actions for " + format(parseISO(getDate(item)), "d MMMM yyyy")} aria-expanded={expandedId === item.id} className="absolute inset-0 z-10 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple sm:hidden" onClick={() => { if (itemIcon === "workout") {notifyRouteNavigation();historyRouter.push((viewHref ?? action.href) as Route);return;} setExpandedId(expandedId === item.id ? null : item.id); setInlineConfirm(null); setInlineError(""); }} />
                        <div className="flex items-start gap-3 max-sm:flex-col max-sm:items-center">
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
                            <p className="text-sm font-medium text-ink">
                              {format(parseISO(getDate(item)), "d MMMM yyyy")}
                            </p>
                            <p className="mt-2 text-sm leading-6 text-muted">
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
                        </div>
                        <div className={`absolute bottom-0 left-1/2 z-20 -translate-x-1/2 translate-y-1/2 sm:hidden ${itemIcon === "workout" ? "!hidden" : ""}`}>
                          <button type="button" disabled={inlineDeleting} aria-expanded={expandedId === item.id} className="frost-pill history-expand-toggle inline-flex items-center gap-1 whitespace-nowrap rounded-full px-4 py-2 text-xs text-ink" onClick={() => { setExpandedId(expandedId === item.id ? null : item.id); setInlineConfirm(null); setInlineError(""); }}>
                            {expandedId === item.id ? "Show Less" : "Show More"} <ChevronDown className={`size-3 transition-transform duration-[220ms] ${expandedId === item.id ? "rotate-180" : ""}`} />
                          </button>
                        </div>
                      </div>
                      <div className={`mt-4 grid transition-[grid-template-rows,opacity] duration-[220ms] ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none sm:hidden ${itemIcon === "workout" ? "!hidden" : ""} ${expandedId === item.id ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} inert={expandedId !== item.id}>
                        <div className="min-h-0 overflow-hidden -mx-3 px-3">
                          <div aria-hidden="true" className="mx-auto h-5 w-0 border-l-2 border-dotted border-purple/70" />
                          <div ref={expandedId === item.id ? expandedPanelRef : undefined} className="frost-card mb-3 rounded-2xl p-4 text-left scroll-mb-4">
                            <div className={`grid transition-[grid-template-rows,opacity] duration-[220ms] ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none ${inlineConfirm === item.id ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} inert={inlineConfirm !== item.id}>
                              <div className="min-h-0 overflow-hidden -mx-2 px-2"><div className="history-inline-content">
                              <p className="text-sm text-ink">{deleteConfirmMessage}</p>
                              <p className="mt-2 text-sm leading-5 text-muted">This will permanently delete this {itemIcon === "measurement" ? "logged measurement" : "logged workout"}. This action cannot be undone.</p>
                              {inlineError && <p role="alert" className="mt-2 text-xs text-negative">{inlineError}</p>}
                              <div className="mt-4 flex justify-end gap-2">
                                <button type="button" disabled={inlineDeleting} className="card-btn-secondary rounded-xl px-4 py-2 text-xs" onClick={() => { setInlineConfirm(null); setInlineError(""); }}>Cancel</button>
                                <button type="button" disabled={inlineDeleting} className="rounded-xl border border-negative/40 bg-negative/15 px-4 py-2 text-xs text-negative" onClick={async () => { if (inlineDeleting) return; setInlineDeleting(true); setInlineError(""); try { await deleteItem(item.id); setItems(current => current.filter(record => record.id !== item.id)); setExpandedId(null); setInlineConfirm(null); } catch { setInlineError("Could not delete this entry. Please try again."); } finally { setInlineDeleting(false); } }}>{inlineDeleting ? "Deleting…" : "Confirm"}</button>
                              </div>
                            </div></div></div>
                            <div className={`grid transition-[grid-template-rows,opacity] duration-[220ms] ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none ${inlineConfirm === item.id ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"}`} inert={inlineConfirm === item.id}>
                              <div className="min-h-0 overflow-hidden -mx-2 px-2"><div className="history-inline-content grid grid-cols-3 gap-2">
                              <Link href={(mobileEditHref ?? action.href) as Route} className="card-btn-secondary !shadow-none flex min-h-11 items-center justify-center rounded-xl px-2 py-3 text-xs">Edit</Link>
                              <Link href={(viewHref ?? action.href) as Route} className="card-btn-secondary !shadow-none flex min-h-11 items-center justify-center rounded-xl px-2 py-3 text-xs">View</Link>
                              <button type="button" className="min-h-11 !shadow-none rounded-xl border border-negative/40 bg-negative/15 px-2 py-3 text-xs text-negative" onClick={() => { setInlineError(""); setInlineConfirm(item.id); }}>Delete</button>
                            </div></div></div>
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

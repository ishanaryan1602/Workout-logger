"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { Dumbbell } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";

export type HistoryRecordBase = { _id: string };

export type HistoryTimelineProps<T extends HistoryRecordBase> = {
  title: string;
  ctaLabel: string;
  ctaHref: string;
  emptyMessage: string;
  apiPath: string;
  deleteConfirmMessage: string;
  monthNavAriaLabel: string;
  refreshKey?: number;
  getDate: (item: T) => string;
  getSummary: (item: T) => string;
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
  emptyMessage,
  apiPath,
  deleteConfirmMessage,
  monthNavAriaLabel,
  refreshKey = 0,
  getDate,
  getSummary,
  getAction,
}: HistoryTimelineProps<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeMonth, setActiveMonth] = useState<string | null>(null);
  const [displayedMonth, setDisplayedMonth] = useState<string | null>(null);
  const [filterPhase, setFilterPhase] = useState<"idle" | "out" | "in">("idle");
  const monthNavRef = useRef<HTMLElement>(null);
  const monthButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [monthIndicator, setMonthIndicator] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let revealTimer: number | undefined;
    const started = Date.now();
    const finish = (next: T[]) => {
      const wait = Math.max(0, 650 - (Date.now() - started));
      revealTimer = window.setTimeout(() => {
        if (!cancelled) {
          setItems(next);
          setLoading(false);
        }
      }, wait);
    };

    setLoading(true);
    fetch(apiPath)
      .then((response) => (response.ok ? response.json() : []))
      .then(finish)
      .catch(() => finish([]));

    return () => {
      cancelled = true;
      if (revealTimer != null) window.clearTimeout(revealTimer);
    };
  }, [apiPath, refreshKey]);

  async function remove(id: string) {
    if (!confirm(deleteConfirmMessage)) return;
    await fetch(`${apiPath}?id=${id}`, { method: "DELETE" });
    setItems((current) => current.filter((item) => item._id !== id));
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

  const visibleGroups = displayedMonth
    ? groups.filter((group) => group.key === displayedMonth)
    : groups;
  const activeMonthIndex =
    activeMonth === null
      ? 0
      : groups.findIndex((group) => group.key === activeMonth) + 1;

  useLayoutEffect(() => {
    const nav = monthNavRef.current;
    const button = monthButtonRefs.current[activeMonthIndex];
    if (!nav || !button) return;
    setMonthIndicator(button.offsetLeft + button.offsetWidth / 2 - 12);
  }, [activeMonthIndex, groups.length, loading]);

  if (loading) {
    return (
      <div className="pt-2 text-left">
        <div className="flex items-center gap-3 text-sm text-muted">
          <span className="h-2 w-2 animate-pulse rounded-full bg-purple" />
          Loading records…
        </div>
      </div>
    );
  }

  const header = (
    <div className="history-header mb-6 flex flex-wrap items-center justify-between gap-4">
      <h2 className="text-xl font-medium">{title}</h2>
      <Link
        href={ctaHref as Route}
        className="inline-flex h-10 items-center justify-center rounded-xl bg-purple px-4 text-sm font-semibold text-white transition hover:brightness-110"
      >
        {ctaLabel}
      </Link>
    </div>
  );

  if (groups.length === 0) {
    return (
      <div className="history-view history-empty-state pt-2 text-left">
        <div className="history-empty-heading mb-0 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-medium">{title}</h2>
          <Link
            href={ctaHref as Route}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-purple px-4 text-sm font-semibold text-white transition hover:brightness-110"
          >
            {ctaLabel}
          </Link>
        </div>
        <p className="mt-3 text-sm leading-6 text-muted">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="history-view pt-2 text-left">
      {header}
      <nav
        ref={monthNavRef}
        aria-label={monthNavAriaLabel}
        className="history-month-nav relative flex flex-wrap gap-x-5 gap-y-3"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 h-[3px] w-6 rounded-full bg-purple transition-[left] duration-300 ease-out"
          style={{ left: monthIndicator }}
        />
        <button
          ref={(button) => {
            monthButtonRefs.current[0] = button;
          }}
          type="button"
          aria-pressed={activeMonth === null}
          onClick={() => setActiveMonth(null)}
          className={`relative pb-3 pt-1 text-xs transition hover:text-ink ${activeMonth === null ? "text-ink" : "text-muted"
            }`}
        >
          All Months
        </button>
        {groups.map((group, index) => (
          <button
            ref={(button) => {
              monthButtonRefs.current[index + 1] = button;
            }}
            type="button"
            key={group.key}
            aria-pressed={activeMonth === group.key}
            onClick={() => setActiveMonth(group.key)}
            className={`relative pb-3 pt-1 text-xs transition hover:text-ink ${activeMonth === group.key ? "text-ink" : "text-muted"
              }`}
          >
            {group.label}
          </button>
        ))}
      </nav>
      <div className="history-scroll mt-5 min-h-0 flex-1 overflow-y-auto">
        <div
          key={displayedMonth ?? "all"}
          className={`history-timeline history-filter-${filterPhase} relative space-y-12 pl-8 before:absolute before:bottom-0 before:left-3 before:top-1 before:border-l-2 before:border-dotted before:border-purple/70`}
        >
          {visibleGroups.map((group) => (
            <section
              key={group.key}
              className="relative before:absolute before:-left-[25px] before:top-2.5 before:h-3 before:w-3 before:rounded-full before:border-2 before:border-purple before:bg-paper"
            >
              <h3 className="history-month-heading text-2xl font-medium tracking-tight">
                {group.label}
              </h3>
              <div className="mt-6 space-y-6">
                {group.items.map((item, index) => {
                  const action = getAction(item);
                  return (
                    <article
                      key={item._id}
                      style={{
                        animationDelay: `${130 + Math.min(index, 6) * 45}ms`,
                      }}
                      className="history-entry-stagger relative"
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/5 text-muted">
                          <Dumbbell
                            className="h-3.5 w-3.5"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink">
                            {format(parseISO(getDate(item)), "d MMMM yyyy")}
                          </p>
                          <p className="mt-2 text-sm leading-6 text-muted">
                            {getSummary(item)}
                          </p>
                          <div className="mt-3 flex items-center gap-4">
                            <Link
                              href={action.href as Route}
                              className="text-xs text-muted transition hover:text-ink"
                            >
                              {action.label}
                            </Link>
                            <button
                              type="button"
                              onClick={() => remove(item._id)}
                              className="text-xs text-negative transition hover:text-purple"
                            >
                              Delete
                            </button>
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

"use client";

import { Children, useRef, useState, type ReactNode } from "react";
import { Badge, Card } from "@/components/ui";
import { TrendDraw } from "@/components/trend-draw";

export type TrendPoint = {
  id: string;
  label: string;
  fullLabel: string;
  isToday: boolean;
  isFuture: boolean;
  daySessions: number;
  daySets: number;
  cumulativeSessions: number;
  cumulativeSets: number;
  splitNames: string;
  value: number;
  /** The program's workout for this date (undefined on rest days). */
  plannedLabel?: string;
  plannedSets?: number;
};

type DayStatus = "logged" | "incomplete" | "missed" | "today" | "upcoming" | "rest";

function dayStatus(day: TrendPoint): DayStatus {
  if (day.daySessions > 0) return day.daySets >= (day.plannedSets ?? 0) ? "logged" : "incomplete";
  if (!day.plannedLabel) return "rest";
  if (day.isToday) return "today";
  return day.isFuture ? "upcoming" : "missed";
}

const STATUS_TEXT: Record<DayStatus, string> = {
  logged: "Logged", incomplete: "Incomplete", missed: "Missed", today: "Today", upcoming: "Upcoming", rest: "Rest",
};

/** One line of feedback for the week, most useful first. */
function weekFeedback(days: TrendPoint[]) {
  const planned = days.filter((day) => day.plannedLabel);
  const today = days.find((day) => day.isToday);
  const next = days.find((day) => day.isFuture && day.plannedLabel);

  if (!planned.length && !today?.daySessions) return "No program planned yet.";
  if (planned.length && planned.every((day) => day.daySessions > 0)) return "Week complete. Every planned session is logged.";
  if (today?.plannedLabel && today.daySessions === 0) return `Today: ${today.plannedLabel} · ${today.plannedSets} sets`;
  if (today?.daySessions) return `Done today: ${today.splitNames} · ${today.daySets}/${today.plannedSets || today.daySets} sets`;
  return `Rest day${next ? ` · Next: ${next.plannedLabel} on ${next.label}` : ""}`;
}

/** This week against the program: a bar per day filled by sets logged vs sets planned, plus feedback. */
export function WeekPlanCard({ title, points, progress }: { title: ReactNode; points: TrendPoint[]; progress: number }) {
  return (
    <Card className="dashboard-flat-card flex h-full flex-col justify-start p-5">
      <div>
        <h2 className="text-base font-medium tracking-tight text-ink">{title}</h2>
        <p className="mt-1.5 text-xs text-ink/70">{weekFeedback(points)}</p>
      </div>

      <div className="relative mt-14">
        {points.every((day) => !day.plannedLabel && !day.daySessions) && <p className="absolute inset-x-0 top-0 flex h-32 items-center justify-center text-sm text-muted">No data</p>}
        <ul className="grid grid-cols-7 gap-2" aria-label="This week by day">
          {points.map((day) => {
            const status = dayStatus(day);
            const fill = day.plannedSets ? Math.min(1, day.daySets / day.plannedSets) : 1;
            return (
              <li
                key={day.id}
                className="flex min-w-0 flex-col items-center gap-1.5"
                aria-label={`${day.fullLabel}: ${day.plannedLabel ?? "Rest"}, ${STATUS_TEXT[status]}${day.daySessions ? `, ${day.daySets} of ${day.plannedSets || day.daySets} sets` : ""}`}
              >
                <div
                  className={`relative flex h-32 w-full max-w-9 items-end justify-center overflow-hidden rounded-xl ${
                    status === "missed" || status === "today" || status === "upcoming" ? "bg-muted/10" : ""
                  }`}
                >
                  {/* Logged and incomplete days are just a bar whose height is sets done vs planned; rest days have none. */}
                  {(status === "logged" || status === "incomplete") && (
                    <span className="relative flex w-full justify-center rounded-xl bg-gradient-to-b from-purple to-purple/35" style={{ height: `${Math.max(8, fill * 100 * progress)}%` }} />
                  )}
                </div>
                <span className={`text-[11px] ${day.isToday ? "font-medium text-ink" : day.isFuture ? "text-muted opacity-45" : "text-muted"}`}>{day.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
}


function smoothCurve(pts: Array<{ x: number; y: number }>) {
  return pts.reduce((acc, point, index, arr) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const prev = arr[index - 1];
    const cx = (prev.x + point.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${point.y}, ${point.x} ${point.y}`;
  }, "");
}

/** Where a point sits across the chart: a lone one in the middle, otherwise spread edge to edge. */
function pointFraction(index: number, count: number) {
  return count === 1 ? 0.5 : index / (count - 1);
}

function buildSeries(source: TrendPoint[], isWeight: boolean, progress: number, weeklyTarget: number) {
  const width = 800;
  const height = 220;
  const padY = 24;
  const baselineY = height - padY;
  // Weight is scaled around its own range so small changes stay visible.
  const values = source.map((point) => point.value);
  const minValue = isWeight && values.length ? Math.min(...values) - 1 : 0;
  const maxValue = isWeight ? Math.max(...values, minValue) + 1 : Math.max(1, weeklyTarget, ...values);

  const coords = source.map((day, index) => {
    const x = pointFraction(index, source.length) * width;
    const targetY = baselineY - ((day.value - minValue) / (maxValue - minValue)) * (height - padY * 2);
    return { ...day, x, y: baselineY + (targetY - baselineY) * progress };
  });

  const hasAny = coords.some((d) => !d.isFuture && d.value > 0);
  const reached = coords.filter((d) => !d.isFuture);
  const activePath = hasAny && reached.length >= 2 ? smoothCurve(reached) : "";
  const activeAreaPath = activePath
    ? `${activePath} L ${reached[reached.length - 1].x} ${baselineY} L ${reached[0].x} ${baselineY} Z`
    : "";

  return { width, height, coords, activePath, activeAreaPath };
}

export function TrendCard({ kind, title, subtitle, points, weeklyTarget, progress }: {
  kind: "sessions" | "weight";
  title: ReactNode;
  subtitle: string;
  points: TrendPoint[];
  weeklyTarget: number;
  progress: number;
}) {
  const [activeChartIndex, setActiveChartIndex] = useState<number | null>(null);
  const isWeight = kind === "weight";
  const svgSeries = buildSeries(points, isWeight, progress, weeklyTarget);
  const highlightedPoint = activeChartIndex !== null
    ? svgSeries.coords[activeChartIndex]
    : svgSeries.coords.find((day) => day.isToday) ?? svgSeries.coords[svgSeries.coords.length - 1];

  return (
    <Card className="dashboard-flat-card flex h-full flex-col justify-between p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 sm:items-center sm:gap-3">
        <div>
          <h2 className="text-base font-medium tracking-tight text-ink">{title}</h2>
          <p className="mt-0.5 text-xs text-muted">{subtitle}</p>
        </div>
        {highlightedPoint && (
          <div className="hidden sm:block"><Badge tone="neutral">
            {isWeight
              ? `${highlightedPoint.fullLabel} · ${highlightedPoint.value} kg`
              : highlightedPoint.isFuture
              ? `${highlightedPoint.fullLabel} · Upcoming`
              : highlightedPoint.daySessions > 0
                ? `${highlightedPoint.fullLabel} · ${highlightedPoint.splitNames} · ${highlightedPoint.daySets} sets (${highlightedPoint.cumulativeSessions}/${weeklyTarget})`
                : `${highlightedPoint.fullLabel} · ${highlightedPoint.cumulativeSessions}/${weeklyTarget} sessions · ${highlightedPoint.cumulativeSets} sets`}
          </Badge></div>
        )}
      </div>

      <div className="relative mt-4 px-1">
        {!points.length && <p className="absolute inset-x-0 top-0 flex h-52 items-center justify-center text-sm text-muted">No data</p>}
        <TrendDraw className="relative h-52 w-full">
          <svg
            viewBox={`0 0 ${svgSeries.width} ${svgSeries.height}`}
            preserveAspectRatio="none"
            className="h-full w-full overflow-visible"
            role="img"
            aria-label={isWeight ? "Body weight curve" : "Weekly sessions curve"}
          >
            <defs>
              <linearGradient
                id={`dashboard-fill-${kind}`}
                gradientUnits="userSpaceOnUse"
                x1="0"
                y1="24"
                x2="0"
                y2="196"
              >
                <stop offset="0%" stopColor="hsl(var(--purple))" stopOpacity="0.2" />
                <stop offset="40%" stopColor="hsl(var(--purple))" stopOpacity="0.07" />
                <stop offset="75%" stopColor="hsl(var(--purple))" stopOpacity="0" />
              </linearGradient>
              {/* Grain hides gradient banding; frequencies differ to offset the stretched viewBox. */}
              <filter id={`dashboard-grain-${kind}`} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
                <feTurbulence type="fractalNoise" baseFrequency="0.4 0.8" numOctaves="2" />
                <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.7 0 0 0 0.45" result="grain" />
                <feComposite in="SourceGraphic" operator="in" in2="grain" />
              </filter>
            </defs>
            {svgSeries.activeAreaPath && (
              <path d={svgSeries.activeAreaPath} fill={`url(#dashboard-fill-${kind})`} filter={`url(#dashboard-grain-${kind})`} />
            )}
            {svgSeries.activePath && (
              <path
                d={svgSeries.activePath}
                fill="none"
                stroke="hsl(var(--purple))"
                strokeWidth="2.5"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          {svgSeries.coords.map((point, index) => {
            const isHighlighted = highlightedPoint?.id === point.id;
            const leftPercent = pointFraction(index, svgSeries.coords.length) * 100;
            const topPercent = (point.y / svgSeries.height) * 100;
            return (
              <span
                key={point.id}
                onMouseEnter={() => setActiveChartIndex(index)}
                onMouseLeave={() => setActiveChartIndex(null)}
                className="absolute -translate-x-1/2 -translate-y-1/2 p-1.5"
                style={{ left: `${leftPercent}%`, top: `${topPercent}%` }}
              >
                <span
                  className={`block rounded-full border-2 transition-transform ${
                    point.isFuture
                      ? `h-2 w-2 bg-paper ${isHighlighted ? "scale-110 border-muted/75" : "border-muted/40"}`
                      : point.daySessions > 0
                        ? `border-purple bg-purple ${isHighlighted ? "h-2.5 w-2.5 scale-110" : "h-2.5 w-2.5"}`
                        : `border-purple bg-paper ${isHighlighted ? "h-2.5 w-2.5 scale-110" : "h-2 w-2"}`
                  }`}
                />
              </span>
            );
          })}
        </TrendDraw>
        <div className={`mt-1.5 flex items-center text-[11px] text-muted ${svgSeries.coords.length === 1 ? "justify-center" : "justify-between"}`}>
          {svgSeries.coords.map((point) => (
            <span
              key={point.id}
              className={
                point.isToday
                  ? "font-medium text-ink"
                  : point.isFuture
                    ? "opacity-45"
                    : undefined
              }
            >
              {point.label}
            </span>
          ))}
        </div>
      </div>
    </Card>
  );
}

/** Swipeable row of cards with a dot per card. */
export function TrendSlider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const slides = Children.toArray(children);
  const offsetOf = (index: number) => {
    const items = trackRef.current?.children;
    return items ? (items[index] as HTMLElement).offsetLeft - (items[0] as HTMLElement).offsetLeft : 0;
  };

  return (
    <div className="flex h-full flex-col">
      <div
        ref={trackRef}
        onScroll={(event) => {
          const left = event.currentTarget.scrollLeft;
          const distances = slides.map((_, index) => Math.abs(offsetOf(index) - left));
          setActive(distances.indexOf(Math.min(...distances)));
        }}
        className="flex flex-1 snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      >
        {slides.map((slide, index) => (
          <div key={index} className="w-full shrink-0 snap-center">{slide}</div>
        ))}
      </div>
      <div className="mt-1 flex justify-center">
        {slides.map((_, index) => (
          <button
            key={index}
            type="button"
            aria-label={`Show card ${index + 1} of ${slides.length}`}
            aria-current={active === index}
            onClick={() => trackRef.current?.scrollTo({ left: offsetOf(index), behavior: "smooth" })}
            className="flex h-5 w-3.5 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple"
          >
            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full transition-colors ${active === index ? "bg-ink" : "bg-muted/40"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

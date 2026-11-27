"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Route } from "next";
import { Footprints, LayoutDashboard, Settings2 } from "lucide-react";

type NavIcon = "dashboard" | "training" | "settings";
const items: readonly [string, string, NavIcon][] = [
  ["Dashboard", "/", "dashboard"],
  ["Training", "/training", "training"],
  ["Settings", "/settings", "settings"],
];

type NavMetrics = {
  startLeft: number;
  gap: number;
  collapsedWidth: number;
  expandedWidths: number[];
};

function Icon({ name }: { name: NavIcon }) {
  const icons = { dashboard: LayoutDashboard, training: Footprints, settings: Settings2 };
  const Component = icons[name];
  return <Component className="topbar-icon" strokeWidth={1.7} aria-hidden="true" />;
}

export function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [pill, setPill] = useState<{ left: number; width: number; ready: boolean; animated: boolean }>({
    left: 0,
    width: 0,
    ready: false,
    animated: false,
  });

  const navRef = useRef<HTMLElement | null>(null);
  const firstItemRef = useRef<HTMLDivElement | null>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const textRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const chromeRef = useRef<{ startLeft: number; gap: number; collapsedWidth: number; chromeWidth: number } | null>(null);
  const metricsRef = useRef<NavMetrics | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPendingHref(null);
    setFocused(null);
  }, [pathname]);

  useEffect(() => {
    if (!pendingHref) return;
    const timer = window.setTimeout(() => setPendingHref(null), 8000);
    return () => window.clearTimeout(timer);
  }, [pendingHref]);

  useEffect(() => {
    for (const [, href] of items) {
      router.prefetch(href as Route);
    }
  }, [router]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current != null) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  function cancelReset() {
    if (resetTimerRef.current != null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }

  function scheduleReset() {
    cancelReset();
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      setHovered(null);
    }, 180);
  }

  const active = (href: string) =>
    href === "/"
      ? pathname === "/"
      : href === "/training"
        ? pathname.startsWith("/training") || pathname.startsWith("/workouts")
        : pathname.startsWith(href);

  const expandedHref =
    hovered ?? focused ?? pendingHref ?? items.find(([, href]) => active(href))?.[1] ?? items[0][1];
  const expandedIndex = Math.max(
    0,
    items.findIndex(([, href]) => href === expandedHref)
  );

  function measureMetrics(settledIndex: number, forceChrome = false): NavMetrics | null {
    const navEl = navRef.current;
    const firstItemEl = firstItemRef.current;
    if (!navEl || !firstItemEl) return null;

    const links = linkRefs.current;
    const texts = textRefs.current;
    if (forceChrome || !chromeRef.current) {
      const settledEl = links[settledIndex];
      const collapsedEl = links.find((el, idx) => el && idx !== settledIndex) ?? null;
      if (!settledEl || !collapsedEl) return null;

      const style = window.getComputedStyle(navEl);
      const navInnerLeft = navEl.getBoundingClientRect().left + navEl.clientLeft;
      const startLeft = firstItemEl.getBoundingClientRect().left - navInnerLeft;
      const gap = Number.parseFloat(style.columnGap || style.gap) || 0;
      const collapsedWidth = collapsedEl.getBoundingClientRect().width;
      const settledExpandedWidth = settledEl.getBoundingClientRect().width;
      const settledTextWidth = texts[settledIndex]?.getBoundingClientRect().width ?? 0;

      chromeRef.current = {
        startLeft,
        gap,
        collapsedWidth,
        chromeWidth: settledExpandedWidth - settledTextWidth,
      };
    }

    const chrome = chromeRef.current;
    const textWidths = items.map((_, idx) => texts[idx]?.getBoundingClientRect().width ?? 0);
    return {
      startLeft: chrome.startLeft,
      gap: chrome.gap,
      collapsedWidth: chrome.collapsedWidth,
      expandedWidths: textWidths.map((w) => chrome.chromeWidth + w),
    };
  }

  function targetPillRect(index: number, metrics: NavMetrics): { left: number; width: number } {
    return {
      left: metrics.startLeft + index * (metrics.collapsedWidth + metrics.gap),
      width: metrics.expandedWidths[index] ?? metrics.collapsedWidth,
    };
  }

  useLayoutEffect(() => {
    let rafId = 0;

    const update = () => {
      if (!metricsRef.current) {
        metricsRef.current = measureMetrics(expandedIndex, true);
      }
      const metrics = metricsRef.current;
      if (!metrics) return;

      const target = targetPillRect(expandedIndex, metrics);
      setPill((prev) => {
        if (!prev.ready) {
          rafId = window.requestAnimationFrame(() => {
            setPill((curr) => (curr.ready && !curr.animated ? { ...curr, animated: true } : curr));
          });
          return { left: target.left, width: target.width, ready: true, animated: false };
        }
        if (Math.abs(prev.left - target.left) < 0.25 && Math.abs(prev.width - target.width) < 0.25) {
          return prev;
        }
        return { ...prev, left: target.left, width: target.width };
      });
    };

    update();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [expandedIndex]);

  const expandedIndexRef = useRef(expandedIndex);
  expandedIndexRef.current = expandedIndex;

  useEffect(() => {
    const syncFromCurrent = (forceChrome: boolean) => {
      const idx = expandedIndexRef.current;
      const next = measureMetrics(idx, forceChrome);
      if (!next) return;
      metricsRef.current = next;
      const target = targetPillRect(idx, next);
      setPill((prev) => ({
        ...prev,
        left: target.left,
        width: target.width,
        ready: true,
      }));
    };

    const observer = new MutationObserver(() => syncFromCurrent(false));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-font"],
    });

    let resizeTimer = 0;
    const handleResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => syncFromCurrent(true), 320);
    };
    window.addEventListener("resize", handleResize);

    let activeEffect = true;
    document.fonts?.ready.then(() => {
      if (activeEffect) syncFromCurrent(false);
    });

    return () => {
      activeEffect = false;
      observer.disconnect();
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <div
      className="topbar-safe-zone"
      onMouseEnter={cancelReset}
      onMouseLeave={scheduleReset}
    >
      <nav
        ref={navRef}
        className={`topbar-nav ${pill.ready ? "has-pill" : ""}`}
        aria-label="Main navigation"
      >
        <span
          aria-hidden="true"
          className={`topbar-pill ${pill.animated ? "is-animated" : ""}`}
          style={{
            transform: `translate3d(${pill.left}px, 0, 0)`,
            width: `${pill.width}px`,
            opacity: pill.ready ? 1 : 0,
          }}
        />
        <Link
          href="/"
          aria-label="Lift Log"
          onClick={() => setPendingHref(pathname !== "/" ? "/" : null)}
          className="topbar-brand"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="topbar-brand-icon"
            aria-hidden="true"
          >
            <path strokeLinecap="round" d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10" />
          </svg>
        </Link>
        {items.map(([label, href, icon], index) => {
          const isActive = active(href);
          const isOptimisticActive = pendingHref ? pendingHref === href : isActive;
          const isExpanded = expandedIndex === index;
          return (
            <div
              key={href}
              ref={index === 0 ? firstItemRef : undefined}
              className="topbar-item"
              onMouseEnter={() => {
                cancelReset();
                setHovered(href);
              }}
            >
              <Link
                ref={(el) => {
                  linkRefs.current[index] = el;
                }}
                href={href as Route}
                aria-label={label}
                aria-current={isActive ? "page" : undefined}
                onFocus={(event) => {
                  if (event.currentTarget.matches(":focus-visible")) {
                    cancelReset();
                    setFocused(href);
                  }
                }}
                onBlur={() => setFocused((prev) => (prev === href ? null : prev))}
                onClick={() => setPendingHref(pathname !== href ? href : null)}
                className={`topbar-link ${isOptimisticActive ? "is-active" : ""} ${
                  isExpanded ? "is-expanded" : ""
                }`}
              >
                <span className="topbar-label">
                  <Icon name={icon} />
                  <span className="topbar-text-wrap">
                    <span className="topbar-text">
                      <span
                        ref={(el) => {
                          textRefs.current[index] = el;
                        }}
                        className="topbar-text-measure"
                      >
                        {label}
                      </span>
                    </span>
                  </span>
                </span>
              </Link>
            </div>
          );
        })}
      </nav>
    </div>
  );
}

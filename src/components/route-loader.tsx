"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { WifiOff, WifiLow } from "lucide-react";
import { usePathname } from "next/navigation";
import { isNavigableUrl, ROUTE_START_EVENT } from "@/lib/route-loader";

type LoaderPhase = "idle" | "visible" | "exiting";

const MIN_VISIBLE_MS = 0;
const SHOW_DELAY_MS = 150;
const COMPLETE_HOLD_MS = 0;
const EXIT_DURATION_MS = 100;
const REVEAL_LEAD_MS = 100;
const SLOW_WAIT_MS = 8000;

function hasBlockingDataBoundary() {
  return window.matchMedia("(width < 640px)").matches &&
    Boolean(document.querySelector('[data-mobile-route-loading="true"]'));
}

function hasLoadingBoundary() {
  return hasBlockingDataBoundary() || Boolean(document.querySelector('[data-route-loading="true"]'));
}

/**
 * Global page-transition loader that checks destination readiness in the background,
 * displays a consistent spinner while loading, and finishes once the destination is ready.
 */
export function RouteLoader() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<LoaderPhase>("idle");
  const [overlayShown, setOverlayShown] = useState(false);
  const [networkIssue, setNetworkIssue] = useState(false);
  const [online, setOnline] = useState(true);
  const destinationRef = useRef("");
  const overlayShownRef = useRef(false);
  const showTimerRef = useRef<number | null>(null);

  const phaseRef = useRef<LoaderPhase>("idle");
  const initialUrlRef = useRef("");
  const lastSettledUrlRef = useRef("");
  const shownAtRef = useRef(0);
  const sawLoadingBoundaryRef = useRef(false);
  const pageReadyRef = useRef(false);
  const readyFramesRef = useRef(0);
  const exitScheduledRef = useRef(false);
  const progressRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const progressPathRef = useRef<SVGPathElement | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const revealPageTimerRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);
  const revealRafRef = useRef<number | null>(null);
  const progressRafRef = useRef<number | null>(null);

  const setRouteTransitionActive = useCallback((active: boolean) => {
    if (typeof document === "undefined") return;
    if (active) {
      document.documentElement.dataset.routeTransition = "active";
    } else {
      delete document.documentElement.dataset.routeTransition;
    }
  }, []);

  const setPhaseSync = useCallback(
    (next: LoaderPhase) => {
      phaseRef.current = next;
      if (next === "idle") {
        setNetworkIssue(false);
        overlayShownRef.current = false;
        setOverlayShown(false);
        setRouteTransitionActive(false);
      }
      setPhase(next);
    },
    [setRouteTransitionActive]
  );

  const clearTimers = useCallback(() => {
    if (showTimerRef.current != null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (exitTimerRef.current != null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (revealPageTimerRef.current != null) {
      window.clearTimeout(revealPageTimerRef.current);
      revealPageTimerRef.current = null;
    }
    if (idleTimerRef.current != null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (safetyTimerRef.current != null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (revealRafRef.current != null) {
      window.cancelAnimationFrame(revealRafRef.current);
      revealRafRef.current = null;
    }
    if (progressRafRef.current != null) {
      window.cancelAnimationFrame(progressRafRef.current);
      progressRafRef.current = null;
    }
  }, []);

  const applyProgressVisuals = useCallback((value: number) => {
    const clamped = Math.max(0, Math.min(100, value));
    const path = progressPathRef.current;
    if (path) {
      path.style.strokeDashoffset = String(100 - clamped);
      path.style.strokeOpacity = clamped < 1 ? String(clamped) : "1";

    }
  }, []);

  const startExitSequence = useCallback(() => {
    if (phaseRef.current !== "visible" || exitScheduledRef.current) return;
    exitScheduledRef.current = true;
    if (showTimerRef.current != null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }

    if (safetyTimerRef.current != null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }

    if (!overlayShownRef.current) {
      lastSettledUrlRef.current = window.location.pathname + window.location.search;
      setPhaseSync("idle");
      return;
    }

    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;

      setPhaseSync("exiting");
      // Release incoming page animations right at the tail of the exit fade so there is no blank pause.
      revealPageTimerRef.current = window.setTimeout(() => {
        revealPageTimerRef.current = null;
        setRouteTransitionActive(false);
      }, Math.max(0, EXIT_DURATION_MS - REVEAL_LEAD_MS));
      idleTimerRef.current = window.setTimeout(() => {
        idleTimerRef.current = null;
        lastSettledUrlRef.current = window.location.pathname + window.location.search;
        setPhaseSync("idle");
      }, EXIT_DURATION_MS);
    }, COMPLETE_HOLD_MS);
  }, [setPhaseSync, setRouteTransitionActive]);

  const runProgressLoop = useCallback(() => {
    if (progressRafRef.current != null) {
      window.cancelAnimationFrame(progressRafRef.current);
    }
    lastFrameTimeRef.current = performance.now();

    const step = (now: number) => {
      if (phaseRef.current !== "visible") {
        progressRafRef.current = null;
        return;
      }

      if (pageReadyRef.current && hasLoadingBoundary()) pageReadyRef.current = false;
      if (!pageReadyRef.current) {
        const loadingBoundaryActive = hasLoadingBoundary();
        if (loadingBoundaryActive) {
          sawLoadingBoundaryRef.current = true;
          readyFramesRef.current = 0;
        } else {
          const currentUrl = window.location.pathname + window.location.search;
          const urlChanged = currentUrl !== initialUrlRef.current;
          if (urlChanged || sawLoadingBoundaryRef.current) {
            readyFramesRef.current += 1;
            if (readyFramesRef.current >= 3) {
              pageReadyRef.current = true;
            }
          }
        }
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTimeRef.current) / 1000));
      lastFrameTimeRef.current = now;

      const elapsed = now - shownAtRef.current;
      const canFinish = pageReadyRef.current && elapsed >= MIN_VISIBLE_MS;
      const target = canFinish ? 100 : 86;
      const current = progressRef.current;
      const rate = canFinish ? 14 : current < 45 ? 5.2 : current < 70 ? 2.4 : 0.85;
      let next = current + (target - current) * (1 - Math.exp(-rate * dt));

      if (canFinish) {
        next = 100;
        progressRef.current = 100;
        applyProgressVisuals(100);
        progressRafRef.current = null;
        startExitSequence();
        return;
      }

      progressRef.current = next;
      applyProgressVisuals(next);
      progressRafRef.current = window.requestAnimationFrame(step);
    };

    progressRafRef.current = window.requestAnimationFrame(step);
  }, [applyProgressVisuals, startExitSequence]);

  const startNavigation = useCallback(
    (fromUrl: string) => {
      if (phaseRef.current === "visible") return;
      clearTimers();
      initialUrlRef.current = fromUrl;
      setNetworkIssue(false);
      progressRef.current = 0;
      shownAtRef.current = performance.now();
      sawLoadingBoundaryRef.current = hasLoadingBoundary();
      pageReadyRef.current = false;
      readyFramesRef.current = 0;
      exitScheduledRef.current = false;
      setPhaseSync("visible");
      overlayShownRef.current = false;
      setOverlayShown(false);
      setRouteTransitionActive(false);
      showTimerRef.current = window.setTimeout(() => {
        showTimerRef.current = null;
        if (phaseRef.current !== "visible" || exitScheduledRef.current) return;
        overlayShownRef.current = true;
        setOverlayShown(true);
        setRouteTransitionActive(true);
      }, SHOW_DELAY_MS);

      revealRafRef.current = window.requestAnimationFrame(() => {
        revealRafRef.current = null;
        if (phaseRef.current === "visible") {
          applyProgressVisuals(0);
          runProgressLoop();
        }
      });

      safetyTimerRef.current = window.setTimeout(() => {
        safetyTimerRef.current = null;
        setNetworkIssue(true);
      }, SLOW_WAIT_MS);
    },
    [applyProgressVisuals, clearTimers, runProgressLoop, setPhaseSync, setRouteTransitionActive, startExitSequence]
  );

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    lastSettledUrlRef.current = window.location.pathname + window.location.search;
  }, [pathname]);

  useEffect(() => {
    lastSettledUrlRef.current = window.location.pathname + window.location.search;

    function onClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.hasAttribute("data-no-loader")) return;
      const destination = new URL(anchor.href, window.location.href);
      if (destination.pathname === window.location.pathname) return;

      if (
        !isNavigableUrl(
          anchor.getAttribute("href"),
          window.location.href,
          anchor.target,
          anchor.hasAttribute("download")
        )
      ) {
        return;
      }

      destinationRef.current = destination.pathname + destination.search;
      startNavigation(window.location.pathname + window.location.search);
    }

    function onProgrammaticStart() {
      destinationRef.current = "";
      startNavigation(window.location.pathname + window.location.search);
    }

    function onPopState() {
      const nextUrl = window.location.pathname + window.location.search;
      if (nextUrl === "/" && !hasLoadingBoundary()) {
        clearTimers();
        lastSettledUrlRef.current = nextUrl;
        setPhaseSync("idle");
        return;
      }
      if (nextUrl !== lastSettledUrlRef.current) {
        startNavigation(lastSettledUrlRef.current);
      }
    }

    let boundaryWasActive = hasLoadingBoundary();
    const observer = new MutationObserver(() => {
      const loadingBoundaryActive = hasLoadingBoundary();
      if (phaseRef.current !== "idle") { boundaryWasActive = loadingBoundaryActive; return; }
      if (loadingBoundaryActive && !boundaryWasActive) {
        startNavigation(lastSettledUrlRef.current);
      }
      boundaryWasActive = loadingBoundaryActive;
    });

    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-route-loading", "data-session-loading", "data-mobile-route-loading"] });
    if (hasLoadingBoundary() && phaseRef.current === "idle") {
      startNavigation(lastSettledUrlRef.current);
    }
    // Capture phase runs before Next.js <Link> calls e.preventDefault() during React delegation.
    document.addEventListener("click", onClick, true);
    window.addEventListener(ROUTE_START_EVENT, onProgrammaticStart);
    window.addEventListener("popstate", onPopState);

    return () => {
      observer.disconnect();
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(ROUTE_START_EVENT, onProgrammaticStart);
      window.removeEventListener("popstate", onPopState);
      clearTimers();
      delete document.documentElement.dataset.routeTransition;
    };
  }, [clearTimers, startNavigation, setPhaseSync]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    const reconnect = () => { update(); if (phaseRef.current === "visible" && destinationRef.current) window.location.assign(destinationRef.current); };
    update();
    window.addEventListener("offline", update);
    window.addEventListener("online", reconnect);
    return () => { window.removeEventListener("offline", update); window.removeEventListener("online", reconnect); };
  }, []);

  if (phase === "idle" || !overlayShown) return null;
  if (networkIssue && phase === "visible") return (
    <div className="route-loader-surface fixed inset-0 z-[25] flex items-center justify-center px-6 pb-24 sm:pb-0" role="status">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center text-ink">
        <div className="rounded-xl bg-current/5 p-3">{online ? <WifiLow size={24}/> : <WifiOff size={24}/>}</div>
        <div><p className="text-sm font-semibold">{online ? "Slow internet connection" : "No internet connection"}</p><p className="mt-2 text-xs leading-relaxed text-muted">{online ? "This page is taking longer to load. Please check your connection." : "You’re currently offline. Reconnect to load this page."}</p></div>
        <div className="flex gap-2"><button className="rounded-lg bg-ink px-4 py-2 text-xs font-medium text-paper" onClick={() => window.location.assign(destinationRef.current || window.location.href)}>Try again</button><button className="rounded-lg bg-transparent px-4 py-2 text-xs text-muted transition-colors hover:text-ink" onClick={() => { clearTimers(); setPhaseSync("idle"); window.location.assign(initialUrlRef.current || "/"); }}>Go back</button></div>
        <p className="text-[10px] text-muted">Automatically retries when connected</p>
      </div>
    </div>
  );

  const transitionStyle = {
    transitionDuration: phase === "exiting" ? `${EXIT_DURATION_MS}ms` : "200ms",
    transitionTimingFunction:
      phase === "exiting"
        ? "cubic-bezier(0.45, 0, 0.55, 1)"
        : "cubic-bezier(0.22, 1, 0.36, 1)",
  };

  return (
    <div
      role="status"
      aria-live="polite"
      data-route-loader={phase}
      style={transitionStyle}
      className={`route-loader-surface pointer-events-none fixed inset-0 z-[25] flex items-center justify-center transition-opacity ${
        phase === "exiting" ? "opacity-0" : "opacity-100"
      }`}
    >
      <span className="sr-only">Loading…</span>
      <span className="loading-spinner loading-spinner-lg" aria-hidden="true" />
    </div>
  );
}

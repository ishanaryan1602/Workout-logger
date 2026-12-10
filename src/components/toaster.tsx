"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cva } from "class-variance-authority";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { dismissToast, getToastsSnapshot, subscribeToasts, type ToastItem } from "@/lib/toast";

const EMPTY_TOASTS: ToastItem[] = [];

const toastVariants = cva(
  "frost-card glass-toast pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-2xl p-3.5 pr-9 text-left text-ink",
  {
    variants: {
      variant: {
        default: "glass-toast-default",
        success: "glass-toast-success",
        error: "glass-toast-error",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function ToastCard({ item }: { item: ToastItem }) {
  const reduced = useReducedMotion();
  const dismissTimerRef = useRef<number | null>(null);
  const remainingRef = useRef(item.durationMs);
  const startedAtRef = useRef(0);

  const clearDismissTimer = useCallback(() => {
    if (dismissTimerRef.current != null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  // Removing the toast from the store is enough: AnimatePresence in <Toaster> plays the exit.
  const triggerClose = useCallback(() => {
    clearDismissTimer();
    dismissToast(item.id);
  }, [clearDismissTimer, item.id]);

  const startDismissTimer = useCallback(() => {
    if (item.durationMs <= 0) return;
    clearDismissTimer();
    startedAtRef.current = Date.now();
    dismissTimerRef.current = window.setTimeout(triggerClose, remainingRef.current);
  }, [clearDismissTimer, item.durationMs, triggerClose]);

  const pauseDismissTimer = useCallback(() => {
    if (dismissTimerRef.current == null) return;
    clearDismissTimer();
    const elapsed = Date.now() - startedAtRef.current;
    remainingRef.current = Math.max(0, remainingRef.current - elapsed);
  }, [clearDismissTimer]);

  useEffect(() => {
    startDismissTimer();
    return () => {
      clearDismissTimer();

    };
  }, [clearDismissTimer, startDismissTimer]);

  const isError = item.variant === "error";
  const isSuccess = item.variant === "success";
  const compact = item.placement === "above-nav";
  const dragRef = useRef<HTMLDivElement>(null);
  const dragStartX = useRef<number | null>(null);
  const dragDx = useRef(0);

  // Compact toasts have no button: drag sideways to dismiss. The drag lives on a wrapper because the card's own enter/exit animations would override an inline transform.
  function onDragStart(event: React.PointerEvent<HTMLDivElement>) {
    dragStartX.current = event.clientX;
    dragDx.current = 0;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (dragRef.current) dragRef.current.style.transition = "none";
    pauseDismissTimer();
  }
  function onDragMove(event: React.PointerEvent<HTMLDivElement>) {
    if (dragStartX.current == null || !dragRef.current) return;
    dragDx.current = event.clientX - dragStartX.current;
    dragRef.current.style.transform = `translateX(${dragDx.current}px)`;
    dragRef.current.style.opacity = String(Math.max(0.2, 1 - Math.abs(dragDx.current) / 260));
  }
  function onDragEnd() {
    if (dragStartX.current == null || !dragRef.current) return;
    dragStartX.current = null;
    const el = dragRef.current;
    el.style.transition = "transform 180ms ease, opacity 180ms ease";
    if (Math.abs(dragDx.current) > 70) {
      el.style.transform = `translateX(${dragDx.current > 0 ? 360 : -360}px)`;
      el.style.opacity = "0";
      window.setTimeout(() => dismissToast(item.id), 190);
    } else {
      el.style.transform = "translateX(0)";
      el.style.opacity = "1";
      startDismissTimer();
    }
  }

  const card = (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      data-state="open"
      onMouseEnter={pauseDismissTimer}
      onMouseLeave={startDismissTimer}
      onFocusCapture={pauseDismissTimer}
      onBlurCapture={startDismissTimer}
      className={cn(toastVariants({ variant: item.variant }), compact && "!pr-3.5")}
    >
      {!compact && <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border",
          isSuccess && "border-positive/35 bg-positive/15 text-positive",
          isError && "border-negative/35 bg-negative/15 text-negative",
          !isSuccess && !isError && "border-purple/30 bg-purple/15 text-purple"
        )}
      >
        {isError ? (
          <AlertCircle className="h-3.5 w-3.5" strokeWidth={2} />
        ) : (
          <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
        )}
      </span>}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-5 text-ink">{item.title}</p>
        {item.description && (
          <p className="mt-0.5 text-xs leading-4 text-muted">{item.description}</p>
        )}
      </div>
      {!compact && <button
        type="button"
        aria-label="Dismiss notification"
        onClick={triggerClose}
        className="absolute right-2.5 top-2.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>}
    </div>
  );
  return (
    <motion.div
      layout={!reduced}
      initial={reduced ? false : { opacity: 0, y: 14, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 } }}
      exit={{ opacity: 0, y: 10, scale: 0.97, transition: { duration: reduced ? 0 : 0.18, ease: [0.4, 0, 1, 1] } }}
    >
      {compact ? (
        <div
          ref={dragRef}
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
          className="pointer-events-auto touch-pan-y select-none"
        >
          {card}
        </div>
      ) : card}
    </motion.div>
  );
}

/** Global shadcn-style glassmorphic toast viewport mounted at the root layout. */
export function Toaster() {
  const items = useSyncExternalStore(
    subscribeToasts,
    getToastsSnapshot,
    () => EMPTY_TOASTS
  );

  const standard = items.filter((item) => item.placement !== "above-nav");
  const aboveNav = items.filter((item) => item.placement === "above-nav");

  return (
    <>
      {standard.length > 0 && (
        <div
          aria-label="Notifications"
          className="pointer-events-none fixed inset-x-4 bottom-4 z-[90] flex flex-col gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[23rem]"
        >
          <AnimatePresence initial={false}>{standard.map((item) => (
            <ToastCard key={item.id} item={item} />
          ))}</AnimatePresence>
        </div>
      )}
      {aboveNav.length > 0 && (
        // Inset 8px more than .mobile-bottom-nav (16px) on each side so it stays narrower than the navbar; 72px = nav height (63px) + 8px gap.
        <div
          aria-label="Notifications"
          className="toast-above-nav-region pointer-events-none fixed left-[max(24px,env(safe-area-inset-left))] right-[max(24px,env(safe-area-inset-right))] bottom-[calc(max(16px,env(safe-area-inset-bottom))+72px)] z-[90] flex flex-col gap-2 sm:left-auto sm:right-6 sm:bottom-6 sm:w-[23rem]"
        >
          <AnimatePresence initial={false}>{aboveNav.map((item) => (
            <ToastCard key={item.id} item={item} />
          ))}</AnimatePresence>
        </div>
      )}
    </>
  );
}

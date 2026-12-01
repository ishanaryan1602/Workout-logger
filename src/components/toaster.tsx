"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cva } from "class-variance-authority";
import { AlertCircle, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { dismissToast, getToastsSnapshot, subscribeToasts, type ToastItem } from "@/lib/toast";

const EMPTY_TOASTS: ToastItem[] = [];
const EXIT_DURATION_MS = 200;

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

function StandardToastCard({ item }: { item: ToastItem }) {
  const [closing, setClosing] = useState(false);
  const dismissTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const isSignIn = false;
  const remainingRef = useRef(isSignIn && typeof window !== "undefined" && window.matchMedia("(width < 640px)").matches ? 800 : item.durationMs);
  const startedAtRef = useRef(0);

  const clearDismissTimer = useCallback(() => {
    if (dismissTimerRef.current != null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  const triggerClose = useCallback(() => {
    if (closing) return;
    clearDismissTimer();
    setClosing(true);
    exitTimerRef.current = window.setTimeout(() => {
      dismissToast(item.id);
    }, EXIT_DURATION_MS);
  }, [clearDismissTimer, closing, item.id]);

  const startDismissTimer = useCallback(() => {
    if (closing || item.durationMs <= 0) return;
    clearDismissTimer();
    startedAtRef.current = Date.now();
    dismissTimerRef.current = window.setTimeout(triggerClose, remainingRef.current);
  }, [clearDismissTimer, closing, item.durationMs, triggerClose]);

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

  const card = (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      data-state={closing ? "closing" : "open"}
      onMouseEnter={pauseDismissTimer}
      onMouseLeave={startDismissTimer}
      onFocusCapture={pauseDismissTimer}
      onBlurCapture={startDismissTimer}
      className={cn(toastVariants({ variant: item.variant }), isSignIn && "mobile-signin-confirmation")}
    >
      <span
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
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-5 text-ink"><span className={isSignIn ? "sm:hidden" : "hidden"}>Signed in successfully</span><span className={isSignIn ? "hidden sm:inline" : undefined}>{item.title}</span></p>
        {item.description && (
          <p className="mt-0.5 text-xs leading-4 text-muted">{item.description}</p>
        )}
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={triggerClose}
        className="absolute right-2.5 top-2.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
  return isSignIn && typeof document !== "undefined" && window.matchMedia("(width < 640px)").matches ? createPortal(card, document.body) : card;
}

function MobileSignIn({ item }: { item: ToastItem }) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismissToast(item.id), 1000);
    return () => window.clearTimeout(timer);
  }, [item.id]);
  return createPortal(
    <div role="status" aria-live="polite" className="signin-screen fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-paper px-6 text-center text-ink">
      <div className="frost-subcard mb-5 flex size-14 items-center justify-center rounded-2xl text-purple">
        <Check className="size-7" strokeWidth={1.8} />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">Lift <span className="text-purple">Log.</span></h1>
      <p className="mt-3 text-sm font-medium">Signed in successfully</p>
      <p className="mt-1 text-xs text-muted">Welcome back.</p>
      <button type="button" onClick={() => dismissToast(item.id)} className="mt-6 text-xs font-medium text-purple">Continue</button>
    </div>, document.body);
}

function ToastCard({ item }: { item: ToastItem }) {
  if (item.variant === "success" && item.title === "Signed in" && typeof window !== "undefined" && window.matchMedia("(width < 640px)").matches) {
    return <MobileSignIn item={item} />;
  }
  return <StandardToastCard item={item} />;
}

/** Global shadcn-style glassmorphic toast viewport mounted at the root layout. */
export function Toaster() {
  const items = useSyncExternalStore(
    subscribeToasts,
    getToastsSnapshot,
    () => EMPTY_TOASTS
  );

  if (items.length === 0) return null;

  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[90] flex flex-col gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[23rem]"
    >
      {items.map((item) => (
        <ToastCard key={item.id} item={item} />
      ))}
    </div>
  );
}

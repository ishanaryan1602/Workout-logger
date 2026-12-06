export type ToastVariant = "default" | "success" | "error";
// "above-nav": text-only card that floats above the mobile navbar and is swiped away.
export type ToastPlacement = "above-nav";

export type ToastItem = {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  durationMs: number;
  placement?: ToastPlacement;
};

type ToastInput = {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
  placement?: ToastPlacement;
};

export const aboveNav = { placement: "above-nav", durationMs: 5000 } as const;

type Listener = () => void;

const MAX_TOASTS = 3;
const DEFAULT_DURATION_MS = 3500;

let sequence = 0;
let toasts: ToastItem[] = [];
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener();
}

export function getToastsSnapshot(): ToastItem[] {
  return toasts;
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissToast(id: string) {
  const next = toasts.filter((item) => item.id !== id);
  if (next.length === toasts.length) return;
  toasts = next;
  emit();
}

function enqueueToast({ title, description, variant = "default", durationMs = DEFAULT_DURATION_MS, placement }: ToastInput): string {
  sequence += 1;
  const id = `toast-${sequence}`;
  toasts = [...toasts.slice(-(MAX_TOASTS - 1)), { id, title, description, variant, durationMs, placement }];
  emit();
  return id;
}

export const toast = Object.assign(
  (input: ToastInput) => enqueueToast(input),
  {
    success(title: string, description?: string, options?: Pick<ToastInput, "placement" | "durationMs">) {
      return enqueueToast({ title, description, variant: "success", ...options });
    },
    error(title: string, description?: string) {
      return enqueueToast({ title, description, variant: "error" });
    },
  }
);

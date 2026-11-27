export const CLICKABLE_SELECTOR = [
  "a[href]",
  "button",
  "summary",
  "select",
  'input[type="button"]',
  'input[type="submit"]',
  'input[type="reset"]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="file"]',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="option"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  "[data-pressable]",
].join(", ");

const TEXT_INPUT_SELECTOR =
  'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea, [contenteditable=""], [contenteditable="true"]';

const LABELABLE_CLICK_CONTROL_SELECTOR =
  'input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"], input[type="file"], button, select';

const NON_INTERACTIVE_POINTER_CONTAINERS = new Set(["HTML", "BODY", "MAIN", "FORM"]);

/**
 * Computes a subtle, proportional press scale factor (~3px inward travel per side)
 * so small icon buttons and large cards feel equally tactile without jitter.
 */
export function computePressScale(width: number, height: number): number {
  const dominant = Math.max(width, height, 80);
  const raw = 1 - 6 / dominant;
  return Math.round(Math.min(0.985, Math.max(0.935, raw)) * 1000) / 1000;
}

/**
 * Normalizes a computed CSS `scale` string (e.g. "none", "0.96", "0.96 0.96")
 * into a single numeric scale string suitable for WAAPI keyframe interpolation.
 */
export function normalizeComputedScale(value: string | null | undefined): string {
  if (!value || value === "none" || value === "auto") return "1";
  const first = Number.parseFloat(value.trim().split(/\s+/)[0] ?? "");
  return Number.isFinite(first) && first > 0 ? String(first) : "1";
}

export function isElementDisabled(element: Element): boolean {
  if (
    element.hasAttribute("disabled") ||
    element.getAttribute("aria-disabled") === "true" ||
    element.hasAttribute("data-no-press")
  ) {
    return true;
  }
  try {
    return element.matches(":disabled");
  } catch {
    return false;
  }
}

/**
 * Resolves the clickable element to animate for a pointer, keyboard, or click target.
 * Returns null for disabled controls, text/number inputs, and non-interactive containers.
 */
export function resolveClickableTarget(target: EventTarget | null): HTMLElement | SVGElement | null {
  if (!(target instanceof Element)) return null;
  if (target.closest(TEXT_INPUT_SELECTOR)) return null;

  const semantic = target.closest(CLICKABLE_SELECTOR);
  if (semantic) {
    if (isElementDisabled(semantic)) return null;
    if (semantic instanceof HTMLElement || semantic instanceof SVGElement) {
      return semantic;
    }
    return null;
  }

  const label = target.closest("label");
  if (label instanceof HTMLLabelElement && label.control) {
    if (
      label.control.matches(LABELABLE_CLICK_CONTROL_SELECTOR) &&
      !isElementDisabled(label.control)
    ) {
      return label.control;
    }
    return null;
  }

  if (!(target instanceof HTMLElement)) return null;

  let current: HTMLElement | null = target;
  let pointerAncestor: HTMLElement | null = null;
  while (current && !NON_INTERACTIVE_POINTER_CONTAINERS.has(current.tagName)) {
    if (getComputedStyle(current).cursor !== "pointer") break;
    pointerAncestor = current;
    current = current.parentElement;
  }

  if (!pointerAncestor || isElementDisabled(pointerAncestor)) return null;
  return pointerAncestor;
}

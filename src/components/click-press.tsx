"use client";

import { useEffect } from "react";
import {
  computePressScale,
  normalizeComputedScale,
  resolveClickableTarget,
} from "@/lib/click-press";

type PressableElement = HTMLElement | SVGElement;

type PressState = {
  anim: Animation | null;
  pressedAt: number;
  released: boolean;
  releaseTimer: number | null;
};

const MIN_PRESS_MS = 75;
const PRESS_DURATION_MS = 95;
const RELEASE_DURATION_MS = 210;
const RECENT_TRIGGER_TTL_MS = 500;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function readCurrentScale(element: PressableElement): string {
  return normalizeComputedScale(getComputedStyle(element).scale);
}

/**
 * Global delegated press-and-release feedback so every clickable control
 * smoothly scales down on press and settles back up without layout or hover jitter.
 */
export function ClickPress() {
  useEffect(() => {
    const states = new WeakMap<PressableElement, PressState>();
    const activeElements = new Set<PressableElement>();
    const activePointers = new Map<number, PressableElement>();
    const activeKeys = new Map<string, PressableElement>();
    const recentTriggers = new WeakMap<PressableElement, number>();

    function runRelease(element: PressableElement, state: PressState) {
      state.releaseTimer = null;
      if (!element.isConnected) {
        state.anim?.cancel();
        state.anim = null;
        activeElements.delete(element);
        states.delete(element);
        return;
      }

      const fromScale = readCurrentScale(element);
      state.anim?.cancel();

      if (typeof element.animate !== "function") {
        activeElements.delete(element);
        states.delete(element);
        return;
      }

      const anim = element.animate([{ scale: fromScale }, { scale: "1" }], {
        duration: RELEASE_DURATION_MS,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      });

      state.anim = anim;
      anim.onfinish = () => {
        if (state.anim === anim) {
          anim.cancel();
          state.anim = null;
          activeElements.delete(element);
          states.delete(element);
        }
      };
      anim.oncancel = () => {
        if (state.anim === anim) {
          state.anim = null;
        }
      };
    }

    function startPress(element: PressableElement) {
      if (prefersReducedMotion() || typeof element.animate !== "function") return;

      const existing = states.get(element);
      if (existing?.releaseTimer != null) {
        window.clearTimeout(existing.releaseTimer);
      }

      const startScale = readCurrentScale(element);
      existing?.anim?.cancel();

      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) return;

      const targetScale = computePressScale(rect.width, rect.height);
      const anim = element.animate(
        [{ scale: startScale }, { scale: String(targetScale) }],
        {
          duration: PRESS_DURATION_MS,
          easing: "cubic-bezier(0.2, 0, 0, 1)",
          fill: "forwards",
        }
      );

      const state: PressState = {
        anim,
        pressedAt: performance.now(),
        released: false,
        releaseTimer: null,
      };
      states.set(element, state);
      activeElements.add(element);
    }

    function endPress(element: PressableElement) {
      const state = states.get(element);
      if (!state || state.released) return;
      state.released = true;

      const elapsed = performance.now() - state.pressedAt;
      const wait = Math.max(0, MIN_PRESS_MS - elapsed);
      if (wait > 0) {
        state.releaseTimer = window.setTimeout(() => runRelease(element, state), wait);
      } else {
        runRelease(element, state);
      }
    }

    function releaseAll() {
      activePointers.clear();
      activeKeys.clear();
      for (const element of Array.from(activeElements)) {
        endPress(element);
      }
    }

    function onPointerDown(event: PointerEvent) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const element = resolveClickableTarget(event.target);
      if (!element) return;

      recentTriggers.set(element, performance.now());
      activePointers.set(event.pointerId, element);
      startPress(element);
    }

    function onPointerEnd(event: PointerEvent) {
      const element = activePointers.get(event.pointerId);
      if (!element) return;
      activePointers.delete(event.pointerId);
      endPress(element);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
      const element = resolveClickableTarget(event.target);
      if (!element) return;

      const activatesOnKey =
        event.key === "Enter" ||
        element.tagName === "BUTTON" ||
        element.getAttribute("role") === "button" ||
        element.matches(
          'input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"]'
        );
      if (!activatesOnKey) return;

      recentTriggers.set(element, performance.now());
      startPress(element);

      if (event.key === "Enter") {
        endPress(element);
      } else {
        activeKeys.set(event.code, element);
      }
    }

    function onKeyUp(event: KeyboardEvent) {
      const element = activeKeys.get(event.code);
      if (!element) return;
      activeKeys.delete(event.code);
      endPress(element);
    }

    function onClick(event: MouseEvent) {
      const element = resolveClickableTarget(event.target);
      if (!element) return;

      const lastTriggered = recentTriggers.get(element);
      if (
        lastTriggered != null &&
        performance.now() - lastTriggered < RECENT_TRIGGER_TTL_MS
      ) {
        recentTriggers.delete(element);
        return;
      }

      startPress(element);
      endPress(element);
    }

    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    window.addEventListener("pointerup", onPointerEnd, { capture: true, passive: true });
    window.addEventListener("pointercancel", onPointerEnd, { capture: true, passive: true });
    document.addEventListener("keydown", onKeyDown, { capture: true, passive: true });
    window.addEventListener("keyup", onKeyUp, { capture: true, passive: true });
    document.addEventListener("click", onClick, { capture: true, passive: true });
    window.addEventListener("blur", releaseAll);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("pointerup", onPointerEnd, true);
      window.removeEventListener("pointercancel", onPointerEnd, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("blur", releaseAll);

      for (const element of activeElements) {
        const state = states.get(element);
        if (state?.releaseTimer != null) window.clearTimeout(state.releaseTimer);
        state?.anim?.cancel();
      }
      activeElements.clear();
    };
  }, []);

  return null;
}

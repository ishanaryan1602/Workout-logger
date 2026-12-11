"use client";

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { animate, motion, stagger, useReducedMotion } from "framer-motion";

export type MenuPose = "open" | "closed" | "left" | "right";

const EASE = [0.22, 1, 0.36, 1] as const;
// closed grows up from the bar; left/right are section menus parked beside the open one (they slide, fully opaque).
const poses = {
  open: { opacity: 1, x: "0%", scaleY: 1, visibility: "visible" as const },
  closed: { opacity: 0, x: "0%", scaleY: 0.3, transitionEnd: { visibility: "hidden" as const } },
  left: { opacity: 1, x: "-110%", scaleY: 1, transitionEnd: { visibility: "hidden" as const } },
  right: { opacity: 1, x: "110%", scaleY: 1, transitionEnd: { visibility: "hidden" as const } },
};

/** A phone nav menu: Framer Motion drives its grow/slide and a staggered row entrance (replaces the CSS transform/keyframe rules). */
export function PhoneMenu({ pose, children, ...props }: { pose: MenuPose; children?: ReactNode } & Omit<ComponentProps<typeof motion.div>, "animate" | "initial" | "transition" | "style" | "children">) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const rows = pose === "open" && !reduced ? ref.current?.querySelectorAll<HTMLElement>(":scope > a, :scope > button") : null;
    if (!rows?.length) return;
    const clear = () => rows.forEach((row) => { row.style.removeProperty("opacity"); row.style.removeProperty("transform"); });
    const controls = animate(rows, { opacity: [0, 1], y: [6, 0] }, { duration: 0.27, ease: [0.25, 0.7, 0.25, 1], delay: stagger(0.042) });
    // The last row finishes after the first resolves, so clear on a timer rather than a promise.
    const timer = window.setTimeout(clear, ((rows.length - 1) * 0.042 + 0.27) * 1000 + 60);
    return () => { window.clearTimeout(timer); controls.stop(); clear(); };
  }, [pose, reduced]);

  return (
    <motion.div
      ref={ref}
      initial={false}
      animate={poses[pose]}
      transition={reduced ? { duration: 0 } : { x: { duration: 0.27, ease: EASE }, scaleY: { duration: 0.27, ease: EASE }, opacity: { duration: 0.14, ease: "easeOut" } }}
      style={{ transformOrigin: "50% 100%" }}
      {...props}
    >
      <span aria-hidden="true" className="mobile-quick-menu-bg"><span className="mobile-quick-menu-bg-cut" /></span>
      {children}
    </motion.div>
  );
}

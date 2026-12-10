"use client";

import type { CSSProperties } from "react";
import { motion, useReducedMotion } from "framer-motion";

/** A progress bar fill that grows from 0 to its width, left to right, on mount. */
export function GrowBar({ className, style, delay = 0 }: { className?: string; style?: CSSProperties; delay?: number }) {
  const reduced = useReducedMotion();
  return (
    <motion.span
      className={className}
      style={{ ...style, transformOrigin: "left center" }}
      initial={reduced ? false : { scaleX: 0 }}
      animate={{ scaleX: 1, transition: { duration: reduced ? 0 : 0.7, delay: delay / 1000, ease: [0.22, 1, 0.36, 1] } }}
    />
  );
}

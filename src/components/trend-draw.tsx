"use client";

import type { ComponentProps } from "react";
import { motion, useReducedMotion } from "framer-motion";

const HIDDEN = "inset(-10% 100% -10% -4%)";
const SHOWN = "inset(-10% -4% -10% -4%)";

/** Weekly-progress graph: wipes in left to right (and fades up) when it mounts. */
export function TrendDraw({ as = "div", ...props }: { as?: "div" | "ul" } & Omit<ComponentProps<typeof motion.div>, "initial" | "animate" | "transition">) {
  const reduced = useReducedMotion();
  const Tag = motion[as] as typeof motion.div;
  return (
    <Tag
      initial={reduced ? false : { opacity: 0, clipPath: HIDDEN }}
      animate={{ opacity: 1, clipPath: SHOWN, transition: { duration: reduced ? 0 : 0.6, ease: [0.22, 1, 0.36, 1] } }}
      {...props}
    />
  );
}

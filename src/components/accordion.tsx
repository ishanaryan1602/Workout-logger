"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Expand/collapse row used by the mobile lists. The caller owns the open state and the
 * click logic; this renders the trigger button and the panel that animates open.
 */
export function Accordion({
  open,
  onToggle,
  header,
  triggerClassName,
  panelClassName,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  header: ReactNode;
  triggerClassName?: string;
  panelClassName?: string;
  children: ReactNode;
}) {
  return (
    <>
      <button type="button" data-no-press aria-expanded={open} onClick={onToggle} className={triggerClassName}>
        {header}
      </button>
      <div
        className={cn(
          "grid overflow-hidden transition-[grid-template-rows,opacity] duration-[350ms] ease-[cubic-bezier(.65,0,.35,1)] motion-reduce:transition-none",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          panelClassName,
        )}
        inert={!open}
      >
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </>
  );
}

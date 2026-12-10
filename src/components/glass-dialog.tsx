"use client";

import type { ComponentProps, ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

type ContentProps = Omit<ComponentProps<typeof Dialog.Content>, "asChild" | "forceMount" | "className" | "children">;

/** Radix dialog whose overlay and card enter/exit through Framer Motion (AnimatePresence) instead of CSS keyframes. */
export function GlassDialog({ open, onOpenChange, children, ...contentProps }: ContentProps & { open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }) {
  const reduced = useReducedMotion();
  const t = (d: number, ease: [number, number, number, number]) => (reduced ? { duration: 0 } : { duration: d, ease });
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="history-delete-overlay glass-action-overlay fixed inset-0 z-[70] bg-paper/50 backdrop-blur-lg"
                initial={{ opacity: 0 }} animate={{ opacity: 1, transition: t(0.25, [0, 0, 0.2, 1]) }} exit={{ opacity: 0, transition: t(0.2, [0.4, 0, 1, 1]) }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount {...contentProps}>
              <motion.div
                className="history-delete-dialog glass-action-dialog fixed left-1/2 top-1/2 z-[71] w-[calc(100%-2rem)] max-w-sm rounded-3xl p-6 text-left outline-none"
                style={{ x: "-50%", y: "-50%" }}
                initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1, transition: t(0.28, [0.2, 0.7, 0.3, 1]) }} exit={{ opacity: 0, scale: 0.97, transition: t(0.2, [0.4, 0, 1, 1]) }}
              >
                {children}
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

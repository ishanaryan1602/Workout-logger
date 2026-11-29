"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SectionSidebarItem = readonly [id: string, label: string, disabled?: boolean];

export const WORKSPACE_SIDEBAR_WIDTH_CLASS = "min-[1281px]:grid-cols-[14rem_minmax(0,1fr)]";

/**
 * Single shared two-column workspace shell used across section and detail pages
 * so sidebar width, gap, and alignment stay controlled from one place.
 */
export function SidebarGrid({
  sidebar,
  children,
  className,
  sidebarWidthClass = WORKSPACE_SIDEBAR_WIDTH_CLASS,
}: {
  sidebar: ReactNode;
  children: ReactNode;
  className?: string;
  sidebarWidthClass?: string;
}) {
  return (
    <div className={cn("grid items-start gap-8", sidebarWidthClass, className)}>
      {sidebar}
      {children}
    </div>
  );
}

export function SectionSidebar({ items, activeId, onSelect, ariaLabel, title }: { items: readonly SectionSidebarItem[]; activeId: string; onSelect: (id: string) => void; ariaLabel: string; title?: string }) {
  const navRef = useRef<HTMLElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const activeIndex = Math.max(0, items.findIndex(([id, , disabled]) => id === activeId && !disabled));

  const scrollToTab = (id: string) => {
    const nav = navRef.current;
    const button = buttonRefs.current[id];
    if (!nav || !button || nav.scrollWidth <= nav.clientWidth + 1) return;
    nav.scrollTo({ left: Math.max(0, button.offsetLeft), behavior: "smooth" });
  };

  useEffect(() => {
    scrollToTab(activeId);
  }, [activeId]);

  return <aside className="min-w-0 self-start max-sm:hidden min-[1281px]:sticky min-[1281px]:top-0">{title && <p className="px-1 text-xs uppercase tracking-[.16em] text-muted min-[1281px]:px-3">{title}</p>}<nav ref={navRef} className={`relative flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] min-[1281px]:flex-col min-[1281px]:pb-0 ${title ? "mt-2 min-[1281px]:mt-3" : ""}`} aria-label={ariaLabel}>
    <span aria-hidden="true" className="pointer-events-none absolute left-0 top-0 hidden h-6 w-0.5 bg-purple transition-transform duration-300 ease-out min-[1281px]:block" style={{ transform: `translateY(${activeIndex * 48 + 7}px)` }} />{items.map(([id, label, disabled]) => <button key={id} ref={(node) => { buttonRefs.current[id] = node; }} type="button" disabled={disabled} aria-disabled={disabled || undefined} onClick={() => { onSelect(id); scrollToTab(id); }} title={label} className={`section-sidebar-item shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-left text-sm transition min-[1281px]:border-b-0 min-[1281px]:py-2.5 ${disabled ? "cursor-not-allowed border-transparent text-muted/50" : `hover:text-ink ${activeId === id ? "border-purple font-medium text-ink min-[1281px]:font-normal" : "border-transparent text-muted"}`}`}>{label}</button>)}</nav></aside>;
}

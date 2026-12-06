"use client";

import { useLayoutEffect, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PageHeader, MobilePageHeader } from "@/components/ui";
import {
  SectionSidebar,
  SidebarGrid,
  WORKSPACE_SIDEBAR_WIDTH_CLASS,
  type SectionSidebarItem,
} from "@/components/section-sidebar";

export type SectionPageLayoutProps = {
  eyebrow: string;
  title: ReactNode;
  description?: string;
  items: readonly SectionSidebarItem[];
  activeId: string;
  onSelect: (id: string) => void;
  sidebarAriaLabel: string;
  contentAriaLabel?: string;
  fixedViewport?: boolean;
  sidebarWidthClass?: string;
  contentClassName?: string;
  hideStatus?: boolean;
  children: ReactNode;
};

/**
 * Shared two-column workspace layout (PageHeader + sticky SectionSidebar + keyed section panel)
 * used by top-level section pages such as Training and Settings.
 */
export function SectionPageLayout({
  eyebrow,
  title,
  description,
  items,
  activeId,
  onSelect,
  sidebarAriaLabel,
  contentAriaLabel,
  fixedViewport = false,
  sidebarWidthClass = WORKSPACE_SIDEBAR_WIDTH_CLASS,
  contentClassName = "min-h-64",
  hideStatus,
  children,
}: SectionPageLayoutProps) {
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [activeId]);

  const layout = (
    <>
      <MobilePageHeader title={contentAriaLabel ?? items.find(([id]) => id === activeId)?.[1] ?? String(title)} parent={activeId === items[0]?.[0] ? undefined : String(title)} hideStatus={hideStatus} />
      <PageHeader eyebrow={eyebrow} title={title} description={description} className="max-sm:hidden" />
      <SidebarGrid
        className={fixedViewport ? "training-layout min-h-0 flex-1" : undefined}
        sidebarWidthClass={sidebarWidthClass}
        sidebar={
          <SectionSidebar
            items={items}
            activeId={activeId}
            onSelect={onSelect}
            ariaLabel={sidebarAriaLabel}
          />
        }
      >
        {fixedViewport ? (
          <section aria-label={contentAriaLabel} className="training-content min-w-0">
            <div key={activeId} className={cn(contentClassName, "min-[1281px]:flex min-[1281px]:min-h-0 min-[1281px]:flex-1 min-[1281px]:flex-col min-[1281px]:overflow-y-auto")}>
              {children}
            </div>
          </section>
        ) : (
          <div key={activeId} className={cn(contentClassName, "max-sm:px-[6px]")}>
            {children}
          </div>
        )}
      </SidebarGrid>
    </>
  );

  if (fixedViewport) {
    return <div className="training-page flex min-h-0 flex-col max-sm:px-[6px]">{layout}</div>;
  }

  return layout;
}

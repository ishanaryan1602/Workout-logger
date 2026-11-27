"use client";

import type { ReactNode } from "react";
import { PageHeader, type PageHeaderIcon } from "@/components/ui";
import { SectionSidebar, type SectionSidebarItem } from "@/components/section-sidebar";

export type SectionPageLayoutProps = {
  eyebrow: string;
  title: ReactNode;
  icon?: PageHeaderIcon;
  description?: string;
  items: readonly SectionSidebarItem[];
  activeId: string;
  onSelect: (id: string) => void;
  sidebarAriaLabel: string;
  contentAriaLabel?: string;
  fixedViewport?: boolean;
  sidebarWidthClass?: string;
  contentClassName?: string;
  children: ReactNode;
};

/**
 * Shared two-column workspace layout (PageHeader + sticky SectionSidebar + keyed section panel)
 * used by top-level section pages such as Training and Settings.
 */
export function SectionPageLayout({
  eyebrow,
  title,
  icon,
  description,
  items,
  activeId,
  onSelect,
  sidebarAriaLabel,
  contentAriaLabel,
  fixedViewport = false,
  sidebarWidthClass = "md:grid-cols-[14rem_minmax(0,1fr)]",
  contentClassName = "min-h-64",
  children,
}: SectionPageLayoutProps) {
  const layout = (
    <>
      <PageHeader eyebrow={eyebrow} title={title} icon={icon} description={description} />
      <div
        className={`${fixedViewport ? "training-layout min-h-0 flex-1 " : ""}grid gap-8 ${sidebarWidthClass} md:items-start`}
      >
        <SectionSidebar
          items={items}
          activeId={activeId}
          onSelect={onSelect}
          ariaLabel={sidebarAriaLabel}
        />
        {fixedViewport ? (
          <section aria-label={contentAriaLabel} className="training-content min-w-0">
            <div key={activeId} className={contentClassName}>
              {children}
            </div>
          </section>
        ) : (
          <div key={activeId} className={contentClassName}>
            {children}
          </div>
        )}
      </div>
    </>
  );

  if (fixedViewport) {
    return <div className="training-page flex min-h-0 flex-col">{layout}</div>;
  }

  return layout;
}

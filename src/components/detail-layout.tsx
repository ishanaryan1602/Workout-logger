import { Breadcrumbs, type BreadcrumbItem } from "@/components/breadcrumbs";

export function DetailLayout({
  backHref,
  backLabel,
  breadcrumbSection,
  breadcrumbSectionHref,
  currentLabel,
  breadcrumbTail,
  summary,
  sidebar,
  title,
  subtitle,
  actions,
  children,
  scrollable = false,
  showHeader = false,
}: {
  backHref: string;
  backLabel: string;
  breadcrumbSection?: string;
  breadcrumbSectionHref?: string;
  currentLabel?: string;
  breadcrumbTail?: React.ReactNode;
  summary?: React.ReactNode;
  sidebar?: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  scrollable?: boolean;
  showHeader?: boolean;
}) {
  const breadcrumbItems: BreadcrumbItem[] = [{ label: backLabel, href: backHref }];
  if (breadcrumbSection) breadcrumbItems.push({ label: breadcrumbSection, href: breadcrumbSectionHref });
  if (currentLabel) breadcrumbItems.push({ label: currentLabel });
  if (breadcrumbTail) breadcrumbItems.push({ label: String(breadcrumbTail) });

  const headingTitle = title ?? currentLabel ?? breadcrumbSection ?? backLabel;

  return (
    <div className="workout-detail training-page mx-auto flex min-h-0 w-full flex-col">
      <header className="mb-14 max-w-none enter md:mb-[4.75rem]">
        <Breadcrumbs items={breadcrumbItems} compact className="mb-3" />
        <h1 className="text-5xl font-semibold tracking-[-.05em] md:text-7xl">{headingTitle}</h1>
      </header>
      <div className="detail-layout-shell training-layout grid min-h-0 flex-1 items-start gap-8 md:grid-cols-[14rem_minmax(0,1fr)]">
        <aside className="self-start space-y-10 md:sticky md:top-8">
          {summary}
          {sidebar}
        </aside>
        <main
          className={
            scrollable
              ? "detail-layout-main workout-scroll-pane relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
              : "detail-layout-main relative min-w-0"
          }
        >
          {showHeader && (
            <div className="mb-4 flex shrink-0 items-center justify-between gap-4 border-b border-line pb-2">
              <div>
                <h2 className="text-sm font-semibold">{title}</h2>
                {subtitle && <p className="mt-1 text-xs text-muted">{subtitle}</p>}
              </div>
              {actions}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}

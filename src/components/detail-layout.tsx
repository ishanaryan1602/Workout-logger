import { Breadcrumbs, type BreadcrumbItem } from "@/components/breadcrumbs";
import { SidebarGrid } from "@/components/section-sidebar";
import { PageHeader, MobilePageHeader } from "@/components/ui";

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
  description,
  subtitle,
  actions,
  children,
  scrollable = false,
  showHeader = false,
  hideStatus,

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
  description?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  scrollable?: boolean;
  showHeader?: boolean;
  showMobileTitle?: boolean;
  hideStatus?: boolean;
}) {
  const breadcrumbItems: BreadcrumbItem[] = [{ label: backLabel, href: backHref }];
  if (breadcrumbSection) breadcrumbItems.push({ label: breadcrumbSection, href: breadcrumbSectionHref });
  if (currentLabel) breadcrumbItems.push({ label: currentLabel });
  if (breadcrumbTail) breadcrumbItems.push({ label: String(breadcrumbTail) });

  const headingTitle = title ?? currentLabel ?? breadcrumbSection ?? backLabel;

  return (
    <div className="workout-detail training-page mx-auto flex min-h-0 w-full flex-col max-sm:px-[6px]">
      <MobilePageHeader title={String(headingTitle)} backHref={breadcrumbSectionHref ?? backHref} backLabel={breadcrumbSection ?? backLabel} hideStatus={hideStatus} />
      <PageHeader
        title={headingTitle}
        showMobileTitle={false}
        className="max-sm:hidden"
        description={description}
        breadcrumbs={
          <Breadcrumbs
            items={breadcrumbItems}
            compact
            className="workout-detail-breadcrumb mb-3 flex min-h-5 items-center"
          />
        }
      />
      <SidebarGrid
        className="detail-layout-shell training-layout min-h-0 flex-1"
        sidebar={
          summary ? (
            <div className="self-start space-y-10 min-[1281px]:sticky min-[1281px]:top-0">
              {summary}
              {sidebar}
            </div>
          ) : (
            sidebar
          )
        }
      >
        <main
          className={
            scrollable
              ? "detail-layout-main workout-scroll-pane relative flex min-h-0 min-w-0 flex-1 flex-col overflow-visible"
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
      </SidebarGrid>
    </div>
  );
}

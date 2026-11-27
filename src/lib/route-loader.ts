export const ROUTE_START_EVENT = "form:route-start";

/**
 * Notifies the global RouteLoader that a programmatic navigation is starting.
 */
export function notifyRouteNavigation(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ROUTE_START_EVENT));
  }
}

/**
 * Determines whether clicking an anchor href represents an in-app page navigation
 * that should trigger the route loading overlay.
 */
export function isNavigableUrl(
  rawHref: string | null,
  currentHref: string,
  target = "",
  hasDownload = false
): boolean {
  if (!rawHref || hasDownload) return false;
  if (target && target !== "_self") return false;

  try {
    const nextUrl = new URL(rawHref, currentHref);
    const currentUrl = new URL(currentHref);

    if (nextUrl.origin !== currentUrl.origin) return false;
    if (nextUrl.pathname.startsWith("/api/")) return false;
    if (nextUrl.pathname === currentUrl.pathname && nextUrl.search === currentUrl.search) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

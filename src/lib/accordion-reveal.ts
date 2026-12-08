/**
 * Shared mobile accordion behaviour: as an item opens, scroll in step with its expand animation so
 * the whole item ends up above the floating bottom nav. Used by the workout details exercise list
 * and the workout/measurement history lists.
 *
 * Expected markup: `item` contains a panel matching `panelSelector` whose first child holds the
 * full content (the grid-rows 0fr → 1fr pattern). Nothing moves if the item will already fit.
 */

/** Matches the panels' expand transition (duration-[350ms] ease-[cubic-bezier(.65,0,.35,1)]). */
export const ACCORDION_OPEN_MS = 350;
/** Space kept clear above the floating bottom nav. */
const NAV_CLEARANCE = 112;

function scrollParent(element: HTMLElement): HTMLElement {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/** Call right after setting the item open; it measures on the next frame. */
export function revealOpeningItem(getItem: () => HTMLElement | null, panelSelector: string) {
  requestAnimationFrame(() => {
    const item = getItem();
    const panel = item?.querySelector<HTMLElement>(panelSelector);
    const content = panel?.firstElementChild as HTMLElement | null | undefined;
    if (!item || !panel || !content) return;

    const scroller = scrollParent(item);
    const isPage = scroller === document.scrollingElement;
    const viewTop = isPage ? 0 : scroller.getBoundingClientRect().top;
    const viewBottom = Math.min(isPage ? window.innerHeight : scroller.getBoundingClientRect().bottom, window.innerHeight - NAV_CLEARANCE);

    const rect = item.getBoundingClientRect();
    const growth = Math.max(0, content.scrollHeight - panel.getBoundingClientRect().height);
    // A previously open item above this one collapses at the same time, pulling this item up.
    const shrinkAbove = Array.from(document.querySelectorAll<HTMLElement>(panelSelector))
      .filter((other) => other !== panel && other.getBoundingClientRect().bottom <= rect.top + 1)
      .reduce((total, other) => total + other.getBoundingClientRect().height, 0);
    const finalTop = rect.top - shrinkAbove;
    const overflow = rect.bottom - shrinkAbove + growth - viewBottom;
    // Never push the item's top out of view, even if it is taller than the space.
    const distance = Math.min(overflow, finalTop - viewTop - 12);
    if (distance <= 0) return;

    const start = scroller.scrollTop;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      scroller.scrollTop = start + distance;
      return;
    }
    const startedAt = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / ACCORDION_OPEN_MS);
      const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2; // ease-in-out cubic = the panels' cubic-bezier(.65,0,.35,1)
      scroller.scrollTop = start + distance * eased;
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

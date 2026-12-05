"use client";

import { useEffect, useState } from "react";

export type TrailPage = { href: string; title: string };

// Returning to a page already in the trail pops back to it, so two pages never point at each other.
export function visit(trail: TrailPage[], page: TrailPage): TrailPage[] {
  const index = trail.findIndex((item) => item.href === page.href);
  return [...(index === -1 ? trail : trail.slice(0, index)), page];
}

// Session storage, not memory: a full page load must not forget where the user came from.
const STORAGE_KEY = "form:page-trail";

function readTrail(): TrailPage[] {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((item) => typeof item?.href === "string" && item.href.startsWith("/") && typeof item.title === "string") : [];
  } catch {
    return [];
  }
}

/** Records the current page and returns the one the user came from. */
export function usePageTrail(title: string): TrailPage | undefined {
  const [previous, setPrevious] = useState<TrailPage>();
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    const trail = visit(readTrail(), { href: `${pathname}${search}${hash}`, title });
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(trail.slice(-20))); } catch {}
    setPrevious(trail.at(-2));
  }, [title]);
  return previous;
}

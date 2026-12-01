"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const CUR = "nav:current";
const PREV = "nav:previous";

/**
 * Remembers the previous in-app page for this tab, so Back buttons can return
 * there (e.g. a game opened from the bracket goes back to the bracket) even
 * when the browser's own referrer is empty, as it is for home screen launches.
 */
export function NavMemory() {
  const pathname = usePathname();
  useEffect(() => {
    try {
      const current = sessionStorage.getItem(CUR);
      if (current && current !== pathname) sessionStorage.setItem(PREV, current);
      sessionStorage.setItem(CUR, pathname);
    } catch {
      // storage unavailable: Back buttons fall back to their default page
    }
  }, [pathname]);
  return null;
}

/** True when this tab has an earlier in-app page to go back to. */
export function hasInAppHistory(): boolean {
  try {
    return !!sessionStorage.getItem(PREV) && window.history.length > 1;
  } catch {
    return false;
  }
}

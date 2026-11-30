"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * While something on the page is live, re-renders the server data every few
 * seconds. Pauses when the tab is hidden so idle phones don't keep polling.
 */
export function LiveRefresher({ active, intervalMs = 5000 }: { active: boolean; intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const tick = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const id = window.setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [active, intervalMs, router]);
  return null;
}

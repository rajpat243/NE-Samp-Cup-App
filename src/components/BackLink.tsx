"use client";

import { useRouter } from "next/navigation";
import { ArrowLeftIcon } from "./icons";

/**
 * "← Back" for pages that aren't in the bottom nav. Goes back in history when
 * the member came from inside the app, otherwise to `fallback`.
 */
export function BackLink({ fallback = "/home", label = "Back" }: { fallback?: string; label?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        const cameFromApp =
          typeof document !== "undefined" && document.referrer.startsWith(window.location.origin) && window.history.length > 1;
        if (cameFromApp) router.back();
        else router.push(fallback);
      }}
      className="-ml-1 inline-flex items-center gap-1.5 rounded-full px-1 py-1 text-sm font-semibold text-muted hover:text-text"
    >
      <ArrowLeftIcon size={18} />
      {label}
    </button>
  );
}

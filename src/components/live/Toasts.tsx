"use client";

import { useCallback, useRef, useState } from "react";
import { cn } from "@/components/ui";

type Toast = { id: number; text: string; tone: "error" | "info" };

/** Tiny toast queue for RPC errors and confirmations on the officials' consoles. */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const push = useCallback((text: string, tone: Toast["tone"] = "error") => {
    const id = next.current++;
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 5000 : 2500);
  }, []);
  // Top of the screen, so a toast never covers the stat buttons or the nav.
  const view = (
    <div
      className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-50 flex flex-col items-center gap-2 px-4"
      aria-live="assertive"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === "error" ? "alert" : "status"}
          className={cn(
            "pointer-events-auto max-w-md rounded-2xl px-4 py-3 text-sm font-semibold shadow-card",
            t.tone === "error" ? "bg-red-600 text-white" : "bg-navy text-card",
          )}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
  return { push, view };
}

/** Turns a Supabase/PostgREST error into the message raised by our SQL functions. */
export function rpcMessage(error: { message?: string } | null | undefined): string {
  const m = error?.message?.trim();
  if (!m) return "Something went wrong. Try again.";
  if (/fetch|network|Failed to fetch/i.test(m)) return "No connection. Check your signal and try again.";
  return m;
}

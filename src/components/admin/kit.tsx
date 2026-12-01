"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/components/ui";
import type { ActionResult } from "@/app/(app)/admin/actions";

export { buttonCls, inputCls } from "./styles";
import type { ButtonVariant } from "./styles";
import { buttonCls } from "./styles";

export function Notice({ result }: { result: ActionResult | null }) {
  if (!result?.message) return null;
  return (
    <p
      role="status"
      className={cn(
        "rounded-xl px-3 py-2 text-sm font-medium",
        result.ok ? "bg-live-soft text-live" : "bg-red-500/10 text-red-500",
      )}
    >
      {result.message}
    </p>
  );
}

/**
 * Runs a Server Action, optionally after a confirm prompt, and shows the
 * result underneath. Keeps the button disabled while it runs.
 */
export function ActionButton({
  action,
  confirm,
  children,
  variant = "primary",
  size = "md",
  className,
  showResult = true,
  onDone,
}: {
  action: () => Promise<ActionResult>;
  confirm?: string;
  children: ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  className?: string;
  showResult?: boolean;
  onDone?: (r: ActionResult) => void;
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  return (
    <span className={cn("inline-flex flex-col gap-2", className)}>
      <button
        type="button"
        disabled={pending}
        className={buttonCls(variant, size)}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            const r = await action();
            setResult(r);
            onDone?.(r);
          });
        }}
      >
        {pending ? "Working…" : children}
      </button>
      {showResult && <Notice result={result} />}
    </span>
  );
}

/** Re-fetches the page every few seconds while something is live. */
export function LiveRefresher({ active, everyMs = 5000 }: { active: boolean; everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(t);
  }, [active, everyMs, router]);
  if (!active) return null;
  return (
    <p className="inline-flex items-center gap-2 text-xs font-semibold text-live">
      <span className="h-2 w-2 animate-pulse rounded-full bg-live" /> Live, updating every {Math.round(everyMs / 1000)}s
    </p>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block min-w-0 space-y-1.5">
      <span className="text-sm font-semibold text-text">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

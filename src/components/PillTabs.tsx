"use client";

import type { ReactNode } from "react";
import { cn } from "./ui";

export type PillTab<T extends string> = { value: T; label: string; icon?: ReactNode };

/** Horizontally scrolling pill tabs; the active one gets the orange outline. */
export function PillTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: PillTab<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="tablist" className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-full border-2 px-5 py-3 text-base font-semibold whitespace-nowrap transition-colors",
              active
                ? "border-orange bg-orange-soft text-orange"
                : "border-card-border bg-card text-text shadow-card",
            )}
          >
            {t.icon && <span className={active ? "text-orange" : "text-muted"}>{t.icon}</span>}
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

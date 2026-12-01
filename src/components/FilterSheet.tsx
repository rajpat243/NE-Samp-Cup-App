"use client";

import { useEffect, useId, useState } from "react";
import { CheckIcon, ChevronDownIcon } from "./icons";
import { cn } from "./ui";

export type FilterOption<T extends string> = { value: T; label: string };

/**
 * A labelled filter card ("STATUS / All Games") that opens a centered sheet
 * with the options and an orange check on the selected one.
 */
export function FilterSheet<T extends string>({
  label,
  options,
  value,
  onChange,
  compact = false,
}: {
  label: string;
  /** Tighter padding and text, for two filters side by side on a phone. */
  compact?: boolean;
  options: FilterOption<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-2xl border border-card-border bg-card text-left",
          compact ? "px-3 py-2.5 sm:px-4 sm:py-3" : "px-4 py-3",
        )}
      >
        <span className="min-w-0">
          <span className="block text-xs font-medium tracking-wider text-muted uppercase">{label}</span>
          <span className={cn("block font-bold text-navy", compact ? "text-base leading-tight sm:text-lg" : "truncate text-lg")}>
            {current.label}
          </span>
        </span>
        <ChevronDownIcon size={20} className="shrink-0 text-navy" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[var(--overlay)] p-6"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-sm overflow-hidden rounded-3xl bg-card shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p id={titleId} className="border-b border-card-border px-6 py-4 text-sm font-semibold tracking-wider text-muted uppercase">
              {label}
            </p>
            <ul>
              {options.map((o) => {
                const selected = o.value === value;
                return (
                  <li key={o.value}>
                    <button
                      type="button"
                      autoFocus={selected}
                      onClick={() => {
                        onChange(o.value);
                        setOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between px-6 py-4 text-left text-lg",
                        selected ? "bg-orange-soft font-bold text-orange" : "text-navy",
                      )}
                    >
                      {o.label}
                      {selected && <CheckIcon size={22} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

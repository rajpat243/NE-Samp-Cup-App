import { cn } from "@/components/ui";

/** Plain class helpers, usable from server and client components. */
export const inputCls =
  "w-full rounded-xl border border-card-border bg-field px-3 py-2.5 text-base text-text placeholder:text-muted focus:border-orange focus:outline-none";

export type ButtonVariant = keyof typeof variants;

const variants = {
  primary: "bg-orange text-white hover:bg-orange-strong",
  secondary: "border border-card-border bg-card text-text hover:bg-chip",
  danger: "border border-red-500/40 bg-red-500/10 text-red-500 hover:bg-red-500/20",
  quiet: "text-navy hover:bg-chip",
} as const;

export function buttonCls(variant: keyof typeof variants = "primary", size: "sm" | "md" = "md") {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
    size === "sm" ? "min-h-9 px-3 text-sm" : "min-h-11 px-4 text-base",
    variants[variant],
  );
}

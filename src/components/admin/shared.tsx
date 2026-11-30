import type { ReactNode } from "react";
import { Card, cn, SectionTitle } from "@/components/ui";

/** "Hartford Team 1" -> "HT1". */
export function teamAbbr(name: string | null | undefined) {
  if (!name) return "TBD";
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => (/^\d+$/.test(w) ? w : w.charAt(0)))
      .join("")
      .toUpperCase()
      .slice(0, 4) || "?"
  );
}

export function AdminsOnly() {
  return (
    <Card className="p-6 text-center text-muted">
      This page is for admins. If you should have access, ask another admin to promote you.
    </Card>
  );
}

export function AdminSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-48 animate-pulse rounded-full bg-chip" />
      <div className="h-40 animate-pulse rounded-3xl bg-card" />
      <div className="h-40 animate-pulse rounded-3xl bg-card" />
    </div>
  );
}

export function Section({
  title,
  action,
  children,
  className,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <SectionTitle>{title}</SectionTitle>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "live" | "final" | "upcoming" }) {
  return (
    <Card className="px-4 py-3">
      <p
        className={cn(
          "text-2xl font-extrabold",
          tone === "live" ? "text-live" : tone === "final" ? "text-orange" : "text-navy",
        )}
      >
        {value}
      </p>
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
    </Card>
  );
}

export const ROLE_LABEL: Record<string, string> = {
  player: "Player",
  scorekeeper: "Scorekeeper",
  referee: "Referee",
  admin: "Admin",
};

export const STATUS_LABEL: Record<string, string> = {
  scheduled: "Not started",
  shootaround: "Shoot around",
  half1: "1st half",
  halftime: "Halftime",
  half2: "2nd half",
  ot_shootaround: "OT shoot around",
  overtime: "Overtime",
  review: "In review",
  final: "Final",
};

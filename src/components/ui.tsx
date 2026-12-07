import type { ReactNode } from "react";

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-3xl border border-card-border bg-card shadow-card", className)}>{children}</div>
  );
}

/** Big bold italic page title, like "ALL GAMES" in the reference. */
export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="wordmark text-center text-[30px] uppercase sm:text-4xl">{children}</h1>;
}

export function SectionTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn("text-xl font-bold text-text sm:text-2xl", className)}>{children}</h2>;
}

export type GameStatus = "live" | "review" | "upcoming" | "final";

export function StatusBadge({ status }: { status: GameStatus }) {
  const styles: Record<GameStatus, string> = {
    live: "bg-live-soft text-live",
    review: "bg-navy text-card",
    upcoming: "bg-chip text-chip-text",
    final: "bg-orange-soft text-orange",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wider uppercase",
        styles[status],
      )}
    >
      {status === "live" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-live" />}
      {status}
    </span>
  );
}

export function Avatar({
  label,
  size = "md",
  tone = "soft",
}: {
  label: ReactNode;
  size?: "sm" | "md" | "lg";
  tone?: "solid" | "soft";
}) {
  const sizes = { sm: "h-9 w-9 text-xs", md: "h-11 w-11 text-sm", lg: "h-20 w-20 text-2xl" };
  const tones = { solid: "bg-avatar text-avatar-text", soft: "bg-avatar-soft text-avatar-soft-text" };
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full font-extrabold", sizes[size], tones[tone])}>
      {label}
    </span>
  );
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-chip px-3 py-1.5 text-sm font-semibold text-chip-text", className)}>
      {children}
    </span>
  );
}

export function EmptyState({ icon, message }: { icon?: ReactNode; message: string }) {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center text-muted">
      {icon && <div className="text-nav-idle">{icon}</div>}
      <p className="text-base sm:text-lg">{message}</p>
    </div>
  );
}

/** Small orange trophy shown next to the winning team of a final game. */
export function WinnerMark({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("inline-block shrink-0 text-orange", className)}
      role="img"
      aria-label="Winner"
    >
      <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M8 21h8M9 17h6" />
    </svg>
  );
}

/** Text colour for a team name or score once the game is final: the loser goes grey. */
export function resultTone(result: "win" | "loss" | null, normal: string): string {
  return result === "loss" ? "text-muted opacity-60" : normal;
}

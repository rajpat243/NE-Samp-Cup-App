"use client";

import { useEffect, useState } from "react";
import { cn } from "@/components/ui";
import { isRunningLate } from "@/lib/live/derive";

/** Current time, refreshed every 30 seconds, so "running late" shows up without a reload. */
export function useNowEvery(ms = 30_000): number | null {
  // null until mounted, so the server render and the first client render match.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/**
 * Yellow "Running late" tag for a game whose start time has passed but that
 * the clock keeper hasn't started yet. Renders nothing otherwise.
 */
export function RunningLateTag({
  status,
  slotStart,
  className,
}: {
  /** Database status ("scheduled", "half1"...) or the card status ("upcoming"). */
  status: string;
  slotStart: string | null | undefined;
  className?: string;
}) {
  const now = useNowEvery();
  const dbStatus = status === "upcoming" ? "scheduled" : status;
  if (now === null || !isRunningLate({ status: dbStatus, slot_start: slotStart }, now)) return null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full bg-late-soft px-2 py-0.5 text-[11px] font-bold tracking-wide text-late uppercase",
        className,
      )}
      data-testid="running-late"
    >
      Running late
    </span>
  );
}

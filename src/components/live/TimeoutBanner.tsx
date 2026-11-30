"use client";

import { useEffect, useRef, useState } from "react";
import { timeoutLeftMs } from "@/lib/live/derive";
import type { GameRow, TeamSide } from "@/lib/live/types";
import { formatClock, TIMEOUT_MS } from "@/lib/tournament/clock";

/**
 * Remaining time in the current timeout, ticking locally against the server
 * clock. `onExpire` fires once per timeout when it reaches 0.
 */
export function useTimeoutLeft(
  game: Pick<GameRow, "timeout_started_at">,
  offset: number,
  onExpire?: () => void,
): number {
  const compute = () => timeoutLeftMs(game, Date.now() + offset, TIMEOUT_MS);
  const [left, setLeft] = useState(compute);
  const expiredFor = useRef<string | null>(null);
  const started = game.timeout_started_at ?? null;
  useEffect(() => {
    const tick = () => {
      const l = timeoutLeftMs({ timeout_started_at: started }, Date.now() + offset, TIMEOUT_MS);
      setLeft(l);
      if (l === 0 && started && expiredFor.current !== started) {
        expiredFor.current = started;
        onExpire?.();
      }
    };
    tick();
    if (!started) return;
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // onExpire is intentionally not a dependency: it only needs the latest closure when it fires.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, offset]);
  return left;
}

/** "TIMEOUT · Team" with the 30 second countdown, shown on every live scoreboard. */
export function TimeoutBanner({
  game,
  home,
  away,
  offset,
}: {
  game: GameRow;
  home: TeamSide | null;
  away: TeamSide | null;
  offset: number;
}) {
  const left = useTimeoutLeft(game, offset);
  if (left <= 0) return null;
  const team = game.timeout_team_id === home?.id ? home : game.timeout_team_id === away?.id ? away : null;
  return (
    <div
      className="mt-3 flex items-center justify-center gap-3 rounded-2xl bg-orange-soft px-3 py-2 text-orange"
      role="status"
      data-testid="timeout-banner"
    >
      <span className="text-xs font-bold tracking-wider uppercase">Timeout{team ? ` · ${team.name}` : ""}</span>
      <span className="font-mono text-2xl font-extrabold tabular-nums" suppressHydrationWarning>
        {formatClock(left)}
      </span>
    </div>
  );
}

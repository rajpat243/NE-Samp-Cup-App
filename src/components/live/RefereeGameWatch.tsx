"use client";

import { useEffect, useRef } from "react";
import { useGameClock, useLiveGame, useServerOffset } from "@/lib/live/hooks";
import type { GameBundle } from "@/lib/live/types";
import { isStopClockTime } from "@/lib/tournament/clock";
import { MissingTeamControl } from "./MissingTeam";
import { Scoreboard } from "./Scoreboard";

/**
 * Live scoreboard for the game a referee opened from their assignments. When the
 * game clock reaches 2:00 it prompts them that the shot clock is now in effect.
 */
export function RefereeGameWatch({ bundle }: { bundle: GameBundle }) {
  const live = useLiveGame({ game: bundle.game, events: bundle.events });
  const offset = useServerOffset();
  const remaining = useGameClock(live.game, offset);
  const finalTwo = isStopClockTime(live.game.status, remaining);
  const period = `${live.game.status}-${live.game.period}`;
  const alerted = useRef<string | null>(null);

  useEffect(() => {
    if (finalTwo && alerted.current !== period) {
      alerted.current = period;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.([300, 100, 300, 100, 300]);
    }
  }, [finalTwo, period]);

  return (
    <div className="space-y-3">
      <Scoreboard game={live.game} home={bundle.home} away={bundle.away} remaining={remaining} court={bundle.court} mode={live.mode} offset={offset} compact />
      {finalTwo && (
        <p role="alert" data-testid="shot-clock-prompt" className="rounded-2xl bg-orange px-4 py-3 text-center text-base font-extrabold text-white">
          2:00 left · start using the shot clock
        </p>
      )}
      <MissingTeamControl gameId={live.game.id} status={live.game.status} home={bundle.home} away={bundle.away} />
    </div>
  );
}

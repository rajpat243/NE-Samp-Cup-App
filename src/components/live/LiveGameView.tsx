"use client";

import { useGameClock, useLiveGame, useServerOffset } from "@/lib/live/hooks";
import type { GameBundle } from "@/lib/live/types";
import { BoxScoreCard, RecentPlays } from "./BoxScore";
import { Scoreboard } from "./Scoreboard";
import { Card } from "@/components/ui";
import { formatSlotTime, officialNames } from "@/lib/live/derive";

/** Read only live view of one game for every signed in member. */
export function LiveGameView({ bundle }: { bundle: GameBundle }) {
  const live = useLiveGame({ game: bundle.game, events: bundle.events });
  const offset = useServerOffset();
  const remaining = useGameClock(live.game, offset);
  const refs = officialNames(bundle.officials, "ref");

  return (
    <div className="space-y-4">
      <Scoreboard
        game={live.game}
        home={bundle.home}
        away={bundle.away}
        remaining={remaining}
        court={[formatSlotTime(bundle.game.slot_start), bundle.court].filter(Boolean).join(" · ")}
        mode={live.mode}
        offset={offset}
      />
      <BoxScoreCard home={bundle.home} away={bundle.away} events={live.events} />
      <RecentPlays events={live.events} home={bundle.home} away={bundle.away} />
      {refs.length > 0 && (
        <Card className="px-4 py-3 text-sm sm:px-6">
          <span className="font-semibold text-navy">Referees: </span>
          <span className="text-muted">{refs.join(", ")}</span>
        </Card>
      )}
    </div>
  );
}

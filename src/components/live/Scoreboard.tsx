"use client";

import { Card, cn, resultTone, WinnerMark } from "@/components/ui";
import { cardStatus, periodLabel, sideResult, winnerSide } from "@/lib/live/derive";
import type { GameRow, TeamSide } from "@/lib/live/types";
import { TimeoutBanner } from "./TimeoutBanner";
import { RunningLateTag } from "@/components/RunningLate";
import {
  foulPenalty,
  formatClock,
  isPlayingPhase,
  isStopClockTime,
  timeoutsAvailable,
} from "@/lib/tournament/clock";

function teamBadge(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  const letters = words.filter((w) => !/^\d+$/.test(w)).map((w) => w[0]);
  const num = words.find((w) => /^\d+$/.test(w)) ?? "";
  return (letters.join("").slice(0, 3) + num).toUpperCase() || "?";
}

function TeamColumn({
  team,
  score,
  fouls,
  timeoutsUsed,
  opponentFouls,
  game,
  remaining,
  align,
  result,
}: {
  result: "win" | "loss" | null;
  team: TeamSide | null;
  score: number;
  fouls: number;
  timeoutsUsed: number;
  opponentFouls: number;
  game: GameRow;
  remaining: number;
  align: "left" | "right";
}) {
  const playing = isPlayingPhase(game.status);
  // This team shoots free throws when the *other* team is in the penalty.
  const bonus = playing ? foulPenalty(game.status, opponentFouls, remaining) : "none";
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", align === "right" ? "items-end text-right" : "items-start")}>
      <span className="grid h-11 w-11 place-items-center rounded-full bg-avatar-soft text-xs font-extrabold text-avatar-soft-text">
        {team ? teamBadge(team.name) : "?"}
      </span>
      <p className={cn("w-full text-base leading-tight font-bold break-words sm:text-lg", resultTone(result, "text-navy"))}>{team?.name ?? "TBD"}</p>
      <p
        className={cn("text-5xl leading-none font-extrabold tabular-nums sm:text-6xl", resultTone(result, "text-orange"))}
        aria-label={`${team?.name ?? "Team"} score`}
      >
        {score}
      </p>
      {result === "win" && (
        <span className="inline-flex items-center gap-1 rounded-full bg-orange-soft px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-orange uppercase">
          <WinnerMark size={13} /> Winner
        </span>
      )}
      {playing && (
        <div className={cn("mt-1 flex flex-wrap gap-1 text-[11px] font-semibold", align === "right" && "justify-end")}>
          <span className="rounded-full bg-chip px-2 py-0.5 text-chip-text">Fouls {fouls}</span>
          <span className="rounded-full bg-chip px-2 py-0.5 text-chip-text">TO {timeoutsAvailable(timeoutsUsed)}</span>
          {bonus !== "none" && (
            <span className="rounded-full bg-orange-soft px-2 py-0.5 text-orange">
              {bonus === "two_shots" ? "2 shots" : "Bonus 1+1"}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** Big live scoreboard shared by the spectator view and both keeper consoles. */
export function Scoreboard({
  game,
  home,
  away,
  remaining,
  court,
  mode,
  compact,
  offset = 0,
  showTimeout = true,
}: {
  game: GameRow;
  home: TeamSide | null;
  away: TeamSide | null;
  remaining: number;
  court?: string | null;
  mode?: "live" | "polling";
  compact?: boolean;
  /** Server clock offset (ms), for the shared timeout countdown. */
  offset?: number;
  /** The clock keeper has a larger timeout card of their own. */
  showTimeout?: boolean;
}) {
  const status = cardStatus(game.status);
  const showClock = !["scheduled", "review", "final"].includes(game.status);
  const stopClock = isStopClockTime(game.status, remaining);
  const winner = winnerSide(game.status, game.home_score, game.away_score);
  return (
    <Card className={cn("px-4 sm:px-6", compact ? "py-3" : "py-5")}>
      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted sm:text-sm">
        <span className="flex flex-wrap items-center gap-2">
          {court ?? ""}
          <RunningLateTag status={game.status} slotStart={game.slot_start} />
        </span>
        <span className="flex items-center gap-2">
          {status === "live" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-live-soft px-2.5 py-1 text-[11px] font-bold tracking-wider text-live uppercase">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-live" /> Live
            </span>
          )}
          {status === "review" && (
            <span className="rounded-full bg-navy px-2.5 py-1 text-[11px] font-bold tracking-wider text-card uppercase">
              Review
            </span>
          )}
          {status === "final" && (
            <span className="rounded-full bg-orange-soft px-2.5 py-1 text-[11px] font-bold tracking-wider text-orange uppercase">
              Final
            </span>
          )}
          {mode === "polling" && status === "live" && (
            <span className="text-[11px] text-muted" title="Live connection not available, refreshing every 5 seconds">
              ↻ 5s
            </span>
          )}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-start gap-2 sm:gap-4">
        <TeamColumn
          team={home}
          score={game.home_score}
          fouls={game.home_team_fouls}
          timeoutsUsed={game.home_timeouts_used}
          opponentFouls={game.away_team_fouls}
          game={game}
          remaining={remaining}
          align="left"
          result={sideResult(winner, "home")}
        />
        <div className="flex flex-col items-center gap-1 pt-2 text-center">
          <span className="text-xs font-bold tracking-wider text-muted uppercase">
            {periodLabel(game.status, game.period)}
          </span>
          {showClock && (
            <span
              className={cn(
                "rounded-2xl px-3 py-1 font-mono text-3xl font-bold tabular-nums sm:text-4xl",
                stopClock ? "bg-orange text-white" : "bg-segment text-text",
              )}
              aria-label="Game clock"
              data-testid="game-clock"
              suppressHydrationWarning
            >
              {formatClock(remaining)}
            </span>
          )}
          {showClock && !game.clock_running && (
            <span className="text-[11px] font-semibold text-muted uppercase">Paused</span>
          )}
        </div>
        <TeamColumn
          team={away}
          score={game.away_score}
          fouls={game.away_team_fouls}
          timeoutsUsed={game.away_timeouts_used}
          opponentFouls={game.home_team_fouls}
          game={game}
          remaining={remaining}
          align="right"
          result={sideResult(winner, "away")}
        />
      </div>
      {showTimeout && <TimeoutBanner game={game} home={home} away={away} offset={offset} />}
    </Card>
  );
}

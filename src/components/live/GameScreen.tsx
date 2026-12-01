"use client";

import { useCallback, useEffect, useState } from "react";
import { FitText } from "@/components/FitText";
import { useGameClock, useLiveGame, useServerOffset } from "@/lib/live/hooks";
import { periodLabel } from "@/lib/live/derive";
import type { GameBundle, GameRow, TeamSide } from "@/lib/live/types";
import {
  foulPenalty,
  formatClock,
  isPlayingPhase,
  isStopClockTime,
  PHASE_MS,
  TIMEOUTS_PER_PERIOD,
  timeoutsAvailable,
} from "@/lib/tournament/clock";
import { useTimeoutLeft } from "./TimeoutBanner";

const BG = "radial-gradient(ellipse at 50% 0%, #16233f 0%, #0a1020 55%, #05070d 100%)";
const PANEL = "rgba(255,255,255,.05)";
const PANEL_BORDER = "rgba(255,255,255,.1)";
const ORANGE = "#F2762E";
const MUTED = "rgba(255,255,255,.6)";
const GREEN = "#34D399";
const CURSOR_IDLE_MS = 3_000;

/**
 * Full screen scoreboard for one game, made for a TV or monitor plugged into
 * the clock keeper's laptop. It listens to the same live updates as the
 * scorekeeper console, so every change made there shows up here within a
 * moment. Shows the clock, score, team fouls, timeouts and any running timeout.
 */
export function GameScreen({ bundle }: { bundle: GameBundle }) {
  const court = bundle.court;
  const live = useLiveGame({ game: bundle.game, events: bundle.events });
  const offset = useServerOffset();
  const g = live.game;
  const remaining = useGameClock(g, offset);
  const timeoutLeft = useTimeoutLeft(g, offset);
  const [fullscreen, setFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "f" || e.key === "F") toggleFullscreen();
    };
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    // Hide the mouse pointer when it sits still, so it doesn't sit on the TV.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onMove = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), CURSOR_IDLE_MS);
    };
    onMove();
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousemove", onMove);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [toggleFullscreen]);

  const playing = isPlayingPhase(g.status);
  const showClock = !["review", "final"].includes(g.status);
  const stop = isStopClockTime(g.status, remaining);
  const timeoutTeam =
    g.timeout_team_id === bundle.home?.id ? bundle.home : g.timeout_team_id === bundle.away?.id ? bundle.away : null;
  const state =
    g.status === "final" ? "Final" : g.status === "review" ? "Under review" : periodLabel(g.status, g.period);

  return (
    <main
      className="flex h-dvh w-full flex-col overflow-hidden select-none"
      style={{ background: BG, color: "#fff", padding: "3vh 3vw", cursor: idle ? "none" : "auto" }}
      data-testid="game-screen"
    >
      <header className="flex items-center justify-between gap-6" style={{ fontSize: "clamp(14px, 2.6vh, 34px)" }}>
        <div className="flex min-w-0 items-center gap-[1.2vw]">
          <span className="font-bold tracking-[0.25em] whitespace-nowrap uppercase" style={{ color: ORANGE }}>
            NE Samp Cup
          </span>
          {court && (
            <span className="truncate font-bold" style={{ color: MUTED }}>
              {court}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-[1.2vw]">
          <span
            className="flex items-center gap-2"
            style={{ color: MUTED, fontSize: "clamp(11px, 1.6vh, 20px)" }}
            title={live.mode === "live" ? "Live updates connected" : "Refreshing every few seconds"}
          >
            <span style={{ width: "0.6em", height: "0.6em", borderRadius: 999, background: live.mode === "live" ? GREEN : ORANGE }} />
            {live.mode === "live" ? "Live" : "Reconnecting"}
          </span>
          {!fullscreen && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="rounded-full font-bold"
              style={{ background: ORANGE, color: "#0A0F24", padding: "0.5vh 1.2vw", fontSize: "clamp(12px, 1.8vh, 22px)" }}
            >
              Full screen
            </button>
          )}
        </div>
      </header>

      {/* Period and game clock */}
      <section className="flex flex-col items-center" style={{ marginTop: "1vh" }}>
        <p className="font-extrabold tracking-[0.2em] uppercase" style={{ color: MUTED, fontSize: "clamp(16px, 4vh, 54px)" }}>
          {state}
        </p>
        {showClock && (
          <p
            className="font-mono font-bold tabular-nums"
            style={{
              fontSize: "min(24vh, 22vw)",
              lineHeight: 1,
              padding: "0.04em 0.25em",
              borderRadius: "0.12em",
              background: stop ? ORANGE : "rgba(255,255,255,.06)",
              color: stop ? "#0A0F24" : "#fff",
            }}
            data-testid="screen-clock"
            suppressHydrationWarning
          >
            {/* Before tip off, show the length of the 1st half rather than 0:00. */}
            {formatClock(g.status === "scheduled" ? (PHASE_MS.half1 ?? remaining) : remaining)}
          </p>
        )}
        <p
          className="font-bold tracking-[0.15em] uppercase"
          style={{ fontSize: "clamp(12px, 2.6vh, 34px)", color: MUTED, minHeight: "1.4em", marginTop: "0.6vh" }}
        >
          {showClock && !g.clock_running && g.status !== "scheduled" ? "Paused" : stop ? "Final 2:00 · stop clock" : ""}
        </p>
      </section>

      {/* Teams */}
      <section className="grid min-h-0 flex-1 grid-cols-2" style={{ gap: "3vw", marginTop: "1.5vh" }}>
        <TeamPanel team={bundle.home} game={g} side="home" remaining={remaining} playing={playing} />
        <TeamPanel team={bundle.away} game={g} side="away" remaining={remaining} playing={playing} />
      </section>

      {timeoutLeft > 0 && (
        <div
          className="flex items-center justify-center font-extrabold uppercase"
          style={{
            gap: "2vw",
            marginTop: "2vh",
            borderRadius: "2vh",
            background: ORANGE,
            color: "#0A0F24",
            fontSize: "clamp(18px, 5vh, 64px)",
            padding: "1vh 2vw",
          }}
          role="status"
          data-testid="screen-timeout"
        >
          <span className="min-w-0 text-center break-words">Timeout{timeoutTeam ? ` · ${timeoutTeam.name}` : ""}</span>
          <span className="font-mono tabular-nums" suppressHydrationWarning>
            {formatClock(timeoutLeft)}
          </span>
        </div>
      )}
    </main>
  );
}

function TeamPanel({
  team,
  game,
  side,
  remaining,
  playing,
}: {
  team: TeamSide | null;
  game: GameRow;
  side: "home" | "away";
  remaining: number;
  playing: boolean;
}) {
  const home = side === "home";
  const score = home ? game.home_score : game.away_score;
  const fouls = home ? game.home_team_fouls : game.away_team_fouls;
  const oppFouls = home ? game.away_team_fouls : game.home_team_fouls;
  const left = timeoutsAvailable(home ? game.home_timeouts_used : game.away_timeouts_used);
  // This team shoots free throws when the other team is in the penalty.
  const bonus = playing ? foulPenalty(game.status, oppFouls, remaining) : "none";
  const final = game.status === "final";
  const won = final && score > (home ? game.away_score : game.home_score);

  return (
    <div
      className="flex min-h-0 min-w-0 flex-col items-center justify-between text-center"
      style={{ background: PANEL, border: `0.25vh solid ${won ? ORANGE : PANEL_BORDER}`, borderRadius: "3vh", padding: "2.5vh 2vw" }}
      data-testid={`screen-${side}`}
    >
      <FitText text={team?.name ?? "TBD"} maxVh={6} minPx={16} wrap className="font-extrabold" style={{ lineHeight: 1.1 }} />
      <p
        className="font-display tabular-nums"
        style={{ fontSize: "min(24vh, 18vw)", lineHeight: 1, fontWeight: 900, fontStyle: "italic", color: ORANGE }}
        data-testid={`screen-${side}-score`}
      >
        {score}
      </p>
      {final ? (
        <p className="font-bold tracking-[0.2em] uppercase" style={{ fontSize: "clamp(14px, 3vh, 40px)", color: won ? ORANGE : MUTED }}>
          {won ? "Winner" : " "}
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-center font-bold uppercase" style={{ gap: "2.5vw", fontSize: "clamp(14px, 3.2vh, 42px)" }}>
          <span>
            <span style={{ color: MUTED }}>Fouls </span>
            <span className="tabular-nums" data-testid={`screen-${side}-fouls`}>
              {fouls}
            </span>
          </span>
          <span className="flex items-center" style={{ gap: "0.4em" }} data-testid={`screen-${side}-timeouts`} aria-label={`${left} timeout${left === 1 ? "" : "s"} left`}>
            <span style={{ color: MUTED }}>Timeouts</span>
            {Array.from({ length: TIMEOUTS_PER_PERIOD }, (_, i) => (
              <span
                key={i}
                style={{
                  width: "0.7em",
                  height: "0.7em",
                  borderRadius: 999,
                  background: i < left ? ORANGE : "transparent",
                  border: `0.12em solid ${i < left ? ORANGE : "rgba(255,255,255,.35)"}`,
                }}
              />
            ))}
          </span>
          {bonus !== "none" && (
            <span style={{ background: ORANGE, color: "#0A0F24", borderRadius: 999, padding: "0.1em 0.6em" }}>
              {bonus === "two_shots" ? "2 shots" : "Bonus"}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

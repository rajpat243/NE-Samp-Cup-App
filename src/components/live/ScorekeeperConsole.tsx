"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Card, cn } from "@/components/ui";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import {
  advanceLabel,
  boxScore,
  describeEvent,
  eventBadge,
  recentPlays,
  shortName,
  type PlayerLine,
} from "@/lib/live/derive";
import { useBusy, useGameClock, useLiveGame, useServerOffset } from "@/lib/live/hooks";
import type { Duty, GameBundle, GameRow, StatEvent, StatKind, TeamSide } from "@/lib/live/types";
import {
  PHASE_MS,
  foulPenalty,
  formatClock,
  isPlayingPhase,
  timeoutsAvailable,
} from "@/lib/tournament/clock";
import { BoxScoreCard, RecentPlays, StatusTag } from "./BoxScore";
import { MissingTeamControl } from "./MissingTeam";
import { Scoreboard } from "./Scoreboard";
import { useTimeoutLeft } from "./TimeoutBanner";
import { rpcMessage, useToasts } from "./Toasts";

type Tab = "stats" | "clock";


function BigButton({
  children,
  onClick,
  disabled,
  tone = "neutral",
  className,
  testId,
  pressed,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "neutral" | "orange" | "navy" | "danger" | "soft";
  className?: string;
  testId?: string;
  pressed?: boolean;
}) {
  const tones = {
    neutral: "bg-card border border-card-border text-text",
    orange: "bg-orange text-white border border-orange",
    navy: "bg-navy text-card border border-navy",
    danger: "bg-red-600 text-white border border-red-600",
    soft: "bg-chip text-chip-text border border-chip",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      aria-pressed={pressed}
      className={cn(
        "min-h-14 touch-manipulation rounded-2xl px-3 text-base font-extrabold shadow-card transition select-none active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40",
        tones[tone],
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Two tap confirm for actions that are hard to undo. */
function useConfirm() {
  const [armed, setArmed] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  return {
    armed,
    ask(key: string, run: () => void) {
      if (armed === key) {
        setArmed(null);
        run();
        return;
      }
      setArmed(key);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setArmed(null), 3000);
    },
  };
}

function useRpc(push: (m: string, tone?: "error" | "info") => void) {
  const { busy, run } = useBusy();
  async function call<T>(key: string, fn: string, args: Record<string, unknown>): Promise<T | null> {
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      push("Supabase isn't configured.");
      return null;
    }
    const res = await run(key, async () => supabase.rpc(fn, args));
    if (!res) return null; // another action was already running
    if (res.error) {
      push(rpcMessage(res.error));
      return null;
    }
    return res.data as T;
  }
  return { busy, call };
}

// ---------------------------------------------------------------- stats

const STAT_BUTTONS: { kind: StatKind; value?: number; label: string; tone: "orange" | "neutral" | "danger" | "soft" }[] = [
  { kind: "pts", value: 1, label: "+1", tone: "orange" },
  { kind: "pts", value: 2, label: "+2", tone: "orange" },
  { kind: "pts", value: 3, label: "+3", tone: "orange" },
  { kind: "reb", label: "REB", tone: "neutral" },
  { kind: "stl", label: "STL", tone: "neutral" },
  { kind: "blk", label: "BLK", tone: "neutral" },
  { kind: "pf", label: "Foul", tone: "soft" },
  { kind: "tech", label: "Tech", tone: "soft" },
  { kind: "flagrant", label: "Flagrant", tone: "danger" },
];

function StatsPanel({
  game,
  home,
  away,
  events,
  locked,
  onEvent,
  push,
}: {
  game: GameRow;
  home: TeamSide | null;
  away: TeamSide | null;
  events: StatEvent[];
  locked: boolean;
  onEvent: (e: StatEvent) => void;
  push: (m: string, tone?: "error" | "info") => void;
}) {
  const { busy, call } = useRpc(push);
  const confirm = useConfirm();
  const [teamId, setTeamId] = useState<string | null>(home?.id ?? null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const team = teamId === away?.id ? away : home;
  const lines: PlayerLine[] = team ? boxScore(team, events) : [];
  const selected = lines.find((l) => l.id === playerId) ?? null;
  const notStarted = game.status === "scheduled";
  const last = recentPlays(events, 1)[0];
  const allPlayers = new Map([...(home?.players ?? []), ...(away?.players ?? [])].map((p) => [p.id, p]));

  async function record(kind: StatKind, value = 1) {
    if (!selected) return;
    const ev = await call<StatEvent>(`stat-${kind}-${value}`, "record_stat", {
      p_game: game.id,
      p_player: selected.id,
      p_kind: kind,
      p_value: value,
    });
    if (ev) {
      onEvent(ev);
      push(`${eventBadge(ev)} ${selected.name}`, "info");
      setPlayerId(null);
    }
  }

  async function undo() {
    const ev = await call<StatEvent>("undo", "undo_last_stat", { p_game: game.id });
    if (ev) {
      onEvent(ev);
      push("Last entry undone", "info");
    }
  }

  const disabled = locked || notStarted;

  return (
    <div className="space-y-4">
      {notStarted && (
        <p className="rounded-xl bg-chip px-3 py-2 text-center text-sm font-semibold text-chip-text">
          Stats open once the clock keeper starts the game.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Team">
        {[home, away].map((t) =>
          t ? (
            <BigButton
              key={t.id}
              tone={teamId === t.id ? "navy" : "neutral"}
              pressed={teamId === t.id}
              onClick={() => {
                setTeamId(t.id);
                setPlayerId(null);
              }}
              testId={`team-${t.id}`}
            >
              <span className="break-words">{t.name}</span>
            </BigButton>
          ) : null,
        )}
      </div>

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Player">
        {lines.map((l) => (
          <button
            key={l.id}
            type="button"
            disabled={disabled || l.status !== "ok"}
            onClick={() => setPlayerId(l.id === playerId ? null : l.id)}
            aria-pressed={l.id === playerId}
            data-testid={`player-${l.id}`}
            className={cn(
              "min-h-20 touch-manipulation rounded-2xl border px-3 py-2 text-left shadow-card transition select-none active:scale-[0.98] disabled:opacity-40",
              l.id === playerId ? "border-orange bg-orange-soft" : "border-card-border bg-card",
            )}
          >
            <span className="block text-base leading-tight font-extrabold">
              {l.name}
              <StatusTag status={l.status} />
            </span>
            <span className="mt-1 block text-xs font-semibold text-muted tabular-nums">
              {l.pts} pts · {l.pf} PF{l.tech ? ` · ${l.tech} T` : ""}
            </span>
          </button>
        ))}
        {!lines.length && <p className="col-span-2 py-4 text-center text-sm text-muted">No players on this team.</p>}
      </div>

      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Stat">
        {STAT_BUTTONS.map((b) => {
          const key = `stat-${b.kind}-${b.value ?? 1}`;
          const needsConfirm = b.kind === "flagrant";
          const isArmed = confirm.armed === key;
          return (
            <BigButton
              key={key}
              tone={b.tone}
              testId={`stat-${b.kind}${b.value ? `-${b.value}` : ""}`}
              disabled={disabled || !selected || busy !== null}
              onClick={() =>
                needsConfirm ? confirm.ask(key, () => record(b.kind, b.value)) : record(b.kind, b.value)
              }
              className={cn(b.kind === "pts" && "text-2xl", isArmed && "ring-4 ring-red-400")}
            >
              {busy === key ? "…" : isArmed ? "Confirm?" : b.label}
            </BigButton>
          );
        })}
      </div>
      <p className="-mt-2 text-center text-xs text-muted">
        {selected ? `Recording for ${selected.name}` : "Pick a player, then a stat."}
      </p>

      <BigButton
        tone="neutral"
        testId="undo"
        disabled={locked || !last || busy !== null}
        onClick={undo}
        className="w-full text-sm"
      >
        {busy === "undo"
          ? "Undoing…"
          : last
            ? `Undo: ${eventBadge(last)} ${allPlayers.get(last.player_id) ? shortName(allPlayers.get(last.player_id)!) : ""} (${describeEvent(last)})`
            : "Nothing to undo"}
      </BigButton>
      <RecentPlays events={events} home={home} away={away} limit={8} />
    </div>
  );
}

// ---------------------------------------------------------------- clock

function ClockPanel({
  game,
  home,
  away,
  remaining,
  locked,
  onGame,
  push,
  offset,
}: {
  game: GameRow;
  home: TeamSide | null;
  away: TeamSide | null;
  remaining: number;
  locked: boolean;
  offset: number;
  onGame: (g: GameRow) => void;
  push: (m: string, tone?: "error" | "info") => void;
}) {
  const { busy, call } = useRpc(push);
  const confirm = useConfirm();
  // Shared 30 second timeout countdown, from the timeout start time the server recorded.
  const timeoutLeft = useTimeoutLeft(game, offset, () => {
    push("Timeout over. Resume the clock.", "info");
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.([200, 100, 200]);
  });
  const timeoutTeam =
    game.timeout_team_id === home?.id ? home : game.timeout_team_id === away?.id ? away : null;

  const phaseMs = PHASE_MS[game.status] ?? 0;
  const hasClock = phaseMs > 0;
  const playing = isPlayingPhase(game.status);
  const tied = game.home_score === game.away_score;
  const label = advanceLabel(game.status, tied);

  async function toggle() {
    const g = await call<GameRow>("toggle", game.clock_running ? "clock_pause" : "clock_start", { p_game: game.id });
    if (g) onGame(g);
  }
  async function adjust(deltaMs: number) {
    const target = Math.min(phaseMs, Math.max(0, Math.round(remaining / 1000) * 1000 + deltaMs));
    const g = await call<GameRow>(`adj${deltaMs}`, "clock_set", { p_game: game.id, p_remaining_ms: target });
    if (g) onGame(g);
  }
  async function advance() {
    const g = await call<GameRow>("advance", "advance_phase", { p_game: game.id });
    if (g) onGame(g);
  }
  async function callTimeout(team: TeamSide) {
    const g = await call<GameRow>(`to-${team.id}`, "call_timeout", { p_game: game.id, p_team: team.id });
    if (g) onGame(g);
  }
  async function undoTimeout(team: TeamSide) {
    const g = await call<GameRow>(`undo-${team.id}`, "undo_timeout", { p_game: game.id, p_team: team.id });
    if (g) {
      onGame(g);
      push(`Timeout undone. ${team.name} gets it back.`, "info");
    }
  }
  async function endTimeout() {
    const g = await call<GameRow>("end-timeout", "end_timeout", { p_game: game.id });
    if (g) onGame(g);
  }

  // Ending a half while time is still on the clock needs a second tap.
  const advanceNeedsConfirm = (playing && remaining > 0) || game.status === "half2" || game.status === "overtime";

  return (
    <div className="space-y-4">
      {timeoutLeft > 0 && (
        <Card className="border-orange bg-orange-soft px-4 py-3 text-center" >
          <p className="text-sm font-bold text-orange uppercase">Timeout{timeoutTeam ? ` · ${timeoutTeam.name}` : ""}</p>
          <p className="font-mono text-5xl font-extrabold text-orange tabular-nums" data-testid="timeout-countdown">
            {formatClock(timeoutLeft)}
          </p>
          <button type="button" className="mt-1 text-sm font-semibold text-orange underline" onClick={endTimeout}>
            End timeout early
          </button>
        </Card>
      )}

      <BigButton
        tone={game.clock_running ? "navy" : "orange"}
        testId="clock-toggle"
        disabled={locked || !hasClock || busy !== null}
        onClick={toggle}
        className="w-full min-h-20 text-2xl"
      >
        {busy === "toggle" ? "…" : game.clock_running ? "Pause clock" : remaining < phaseMs ? "Resume clock" : "Start clock"}
      </BigButton>

      {hasClock && (
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Adjust clock">
          {[-10_000, -1_000, 1_000, 10_000].map((d) => (
            <BigButton key={d} tone="soft" disabled={locked || busy !== null} onClick={() => adjust(d)} className="text-sm">
              {d > 0 ? "+" : "−"}
              {Math.abs(d) / 1000}s
            </BigButton>
          ))}
        </div>
      )}

      {playing && (home || away) && (
        <div className="grid grid-cols-2 gap-2">
          {[home, away].map((t) => {
            if (!t) return <div key="none" />;
            const isHome = t.id === home?.id;
            const used = isHome ? game.home_timeouts_used : game.away_timeouts_used;
            const left = timeoutsAvailable(used);
            const fouls = isHome ? game.home_team_fouls : game.away_team_fouls;
            const oppFouls = isHome ? game.away_team_fouls : game.home_team_fouls;
            const penalty = foulPenalty(game.status, oppFouls, remaining);
            return (
              <Card key={t.id} className="space-y-2 px-3 py-3">
                <p className="text-sm font-bold break-words text-navy">{t.name}</p>
                <BigButton
                  tone="neutral"
                  testId={`timeout-${t.id}`}
                  disabled={locked || left === 0 || busy !== null}
                  onClick={() => callTimeout(t)}
                  className="w-full text-sm"
                >
                  {busy === `to-${t.id}` ? "…" : `Timeout (${left} left)`}
                </BigButton>
                {used > 0 && (
                  <button
                    type="button"
                    data-testid={`undo-timeout-${t.id}`}
                    disabled={locked || busy !== null}
                    onClick={() => confirm.ask(`undo-${t.id}`, () => undoTimeout(t))}
                    className="w-full text-xs font-semibold text-orange underline disabled:opacity-50"
                  >
                    {busy === `undo-${t.id}` ? "…" : confirm.armed === `undo-${t.id}` ? "Tap again to undo" : "Undo timeout"}
                  </button>
                )}
                <p className="text-xs text-muted">
                  Team fouls: <span className="font-bold text-text tabular-nums">{fouls}</span>
                </p>
                <p className={cn("text-xs font-semibold", penalty === "none" ? "text-muted" : "text-orange")}>
                  {penalty === "none"
                    ? "No bonus yet"
                    : penalty === "two_shots"
                      ? "Shoots 2 on any foul"
                      : "Shoots 1 and 1"}
                </p>
              </Card>
            );
          })}
        </div>
      )}

      {label && (
        <div className="space-y-1">
          <BigButton
            tone={confirm.armed === "advance" ? "danger" : "navy"}
            testId="advance"
            disabled={locked || busy !== null}
            onClick={() => (advanceNeedsConfirm ? confirm.ask("advance", advance) : advance())}
            className="w-full text-lg"
          >
            {busy === "advance" ? "…" : confirm.armed === "advance" ? `Tap again: ${label}` : label}
          </BigButton>
          {playing && remaining === 0 && (
            <p className="text-center text-sm font-bold text-orange">Time is up. {label}.</p>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- review / final

function ReviewPanel({
  game,
  home,
  away,
  events,
  canFinalize,
  onGame,
  push,
}: {
  game: GameRow;
  home: TeamSide | null;
  away: TeamSide | null;
  events: StatEvent[];
  canFinalize: boolean;
  onGame: (g: GameRow) => void;
  push: (m: string, tone?: "error" | "info") => void;
}) {
  const { busy, call } = useRpc(push);
  const confirm = useConfirm();
  async function finalize() {
    const g = await call<GameRow>("final", "finalize_game", { p_game: game.id });
    if (g) {
      onGame(g);
      push("Final score saved. The game is locked.", "info");
    }
  }
  return (
    <Card className="space-y-4 border-orange px-4 py-4 sm:px-6">
      <div className="text-center">
        <p className="text-sm font-bold tracking-wider text-orange uppercase">Review final score</p>
        <p className="mt-1 text-3xl font-extrabold tabular-nums">
          {home?.name ?? "Home"} {game.home_score} – {game.away_score} {away?.name ?? "Away"}
        </p>
        <p className="mt-1 text-xs text-muted">
          Check the box score with the other keeper. Stats can still be corrected until you confirm.
        </p>
      </div>
      <BoxScoreCard home={home} away={away} events={events} />
      {canFinalize && (
        <BigButton
          tone={confirm.armed === "final" ? "danger" : "orange"}
          testId="finalize"
          disabled={busy !== null}
          onClick={() => confirm.ask("final", finalize)}
          className="w-full text-lg"
        >
          {busy === "final" ? "Saving…" : confirm.armed === "final" ? "Tap again to lock the game" : "Confirm final score"}
        </BigButton>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- console

export function ScorekeeperConsole({
  bundle,
  duties,
  isAdmin,
}: {
  bundle: GameBundle;
  duties: Duty[];
  isAdmin: boolean;
}) {
  const live = useLiveGame({ game: bundle.game, events: bundle.events });
  const offset = useServerOffset();
  const remaining = useGameClock(live.game, offset);
  const { push, view } = useToasts();
  const { busy, call } = useRpc(push);

  // Any scorekeeper can keep stats and run the clock; the two keepers on a
  // court pick a side here and either can fix the other's mistakes.
  const keeper = isAdmin || duties.includes("stats") || duties.includes("clock");
  const tabs: Tab[] = keeper ? ["stats", "clock"] : [];
  const [tab, setTab] = useState<Tab>(duties.includes("clock") && !duties.includes("stats") ? "clock" : "stats");
  const game = live.game;
  const final = game.status === "final";
  const locked = final;

  async function reopen() {
    const g = await call<GameRow>("reopen", "admin_reopen_game", { p_game: game.id });
    if (g) {
      live.applyGame(g);
      push("Score review reopened.", "info");
    }
  }

  if (!tabs.length) {
    return (
      <Card className="px-5 py-6 text-center text-sm text-muted">
        You aren&apos;t a scorekeeper for this game.{" "}
        <Link className="font-semibold text-orange" href={`/games/${game.id}`}>
          Watch it live
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-20 -mx-4 bg-bg/95 px-4 pt-1 pb-2 backdrop-blur sm:-mx-6 sm:px-6">
        <Scoreboard game={game} home={bundle.home} away={bundle.away} remaining={remaining} court={bundle.court} mode={live.mode} offset={offset} showTimeout={tab !== "clock"} compact />
      </div>

      {final && (
        <Card className="space-y-3 px-4 py-4 text-center">
          <p className="text-sm font-semibold">This game is final and locked.</p>
          {isAdmin ? (
            <BigButton tone="orange" testId="reopen" disabled={busy !== null} onClick={reopen} className="w-full">
              {busy === "reopen" ? "Reopening…" : "Reopen score review"}
            </BigButton>
          ) : (
            <p className="text-xs text-muted">Only an admin can reopen it.</p>
          )}
          <BoxScoreCard home={bundle.home} away={bundle.away} events={live.events} />
        </Card>
      )}

      {game.status === "review" && (
        <ReviewPanel
          game={game}
          home={bundle.home}
          away={bundle.away}
          events={live.events}
          canFinalize
          onGame={live.applyGame}
          push={push}
        />
      )}

      <MissingTeamControl gameId={game.id} status={game.status} home={bundle.home} away={bundle.away} />

      <button
        type="button"
        data-testid="open-tv-scoreboard"
        onClick={() =>
          // Its own window, so it can be dragged onto the TV or monitor and made full screen there.
          window.open(`/scoreboard/${game.id}`, `scoreboard-${game.id}`, "popup,width=1280,height=720")
        }
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-card-border bg-card text-sm font-bold text-navy shadow-card hover:bg-chip"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="4" width="20" height="13" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </svg>
        Show scoreboard on a TV
      </button>

      {!final && tabs.length > 1 && (
        <div className="grid grid-cols-2 gap-1 rounded-full bg-segment p-1" role="tablist">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              data-testid={`tab-${t}`}
              onClick={() => setTab(t)}
              className={cn(
                "min-h-11 rounded-full text-sm font-bold transition",
                tab === t ? "bg-card text-text shadow-card" : "text-muted",
              )}
            >
              {t === "stats" ? "Stats" : "Clock"}
            </button>
          ))}
        </div>
      )}

      {!final && tab === "stats" && (
        <StatsPanel
          game={game}
          home={bundle.home}
          away={bundle.away}
          events={live.events}
          locked={locked}
          onEvent={(e) => {
            live.applyEvent(e);
            // the score lives on the game row; fetch it now if Realtime isn't pushing it
            if (live.mode !== "live") live.refresh();
          }}
          push={push}
        />
      )}
      {!final && tab === "clock" && (
        <ClockPanel
          game={game}
          home={bundle.home}
          away={bundle.away}
          remaining={remaining}
          locked={locked}
          onGame={live.applyGame}
          push={push}
          offset={offset}
        />
      )}
      {view}
    </div>
  );
}

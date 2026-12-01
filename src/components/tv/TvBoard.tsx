"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { useServerOffset } from "@/lib/live/hooks";
import { formatSlotTime, periodLabel, timeoutLeftMs, TOURNAMENT_TZ } from "@/lib/live/derive";
import { GAME_COLUMNS, type GameRow } from "@/lib/live/types";
import {
  clockRemaining,
  formatClock,
  isStopClockTime,
  TIMEOUT_MS,
  timeoutsAvailable,
} from "@/lib/tournament/clock";
import { bonusSides, gridFor, isOnCourt, sortForBoard } from "./shape";

const POLL_MS = 3_000;
const LOOKUP_REFRESH_MS = 60_000;
const CURSOR_IDLE_MS = 3_000;
const NAVY = "#0A0F24";
const CARD = "#141B3A";
const CARD_BORDER = "#26305A";
const ORANGE = "#F2762E";
const MUTED = "#9AA6C8";
const GREEN = "#34D399";

type Board = { live: GameRow[]; upcoming: GameRow[]; finals: GameRow[] };
const EMPTY: Board = { live: [], upcoming: [], finals: [] };

const clockFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: TOURNAMENT_TZ });

/** Fetches the board every 3 seconds (and right away when Realtime says a game changed). */
function useBoard() {
  const [board, setBoard] = useState<Board>(EMPTY);
  const [teams, setTeams] = useState<Map<string, string>>(new Map());
  const [courts, setCourts] = useState<Map<number, string>>(new Map());
  const [lastOk, setLastOk] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const inFlight = useRef(false);

  const loadLookups = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const [t, c] = await Promise.all([
      supabase.from("teams").select("id, name"),
      supabase.from("courts").select("id, name"),
    ]);
    if (!t.error && t.data) setTeams(new Map(t.data.map((r) => [r.id as string, r.name as string])));
    if (!c.error && c.data) setCourts(new Map(c.data.map((r) => [r.id as number, r.name as string])));
  }, []);

  const loadGames = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase || inFlight.current) return;
    inFlight.current = true;
    try {
      const [live, upcoming, finals] = await Promise.all([
        supabase.from("games").select(GAME_COLUMNS).not("status", "in", "(scheduled,final)"),
        supabase
          .from("games")
          .select(GAME_COLUMNS)
          .eq("status", "scheduled")
          .not("home_team_id", "is", null)
          .not("away_team_id", "is", null)
          .order("slot_start", { ascending: true, nullsFirst: false })
          .limit(8),
        supabase
          .from("games")
          .select(GAME_COLUMNS)
          .eq("status", "final")
          .not("away_team_id", "is", null)
          .order("finalized_at", { ascending: false, nullsFirst: false })
          .limit(6),
      ]);
      if (live.error || upcoming.error || finals.error) {
        setError(true);
        return;
      }
      setBoard({
        live: (live.data as unknown as GameRow[]).filter((g) => isOnCourt(g.status)),
        upcoming: upcoming.data as unknown as GameRow[],
        finals: finals.data as unknown as GameRow[],
      });
      setError(false);
      setLastOk(Date.now());
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => {
      void loadLookups();
      void loadGames();
    }, 0);
    const poll = setInterval(() => void loadGames(), POLL_MS);
    const lookups = setInterval(() => void loadLookups(), LOOKUP_REFRESH_MS);

    // Realtime is a bonus: polling alone keeps the board right.
    const supabase = getSupabaseBrowser();
    const channel = supabase
      ?.channel("tv-board")
      .on("postgres_changes", { event: "*", schema: "public", table: "games" }, () => void loadGames())
      .subscribe();

    return () => {
      clearTimeout(first);
      clearInterval(poll);
      clearInterval(lookups);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [loadGames, loadLookups]);

  return { board, teams, courts, lastOk, error };
}

/** Re-renders a few times a second so game clocks keep running between polls. */
function useNow(offset: number, everyMs = 250) {
  // 0 until mounted: the page is prerendered, so the clock can only start in the browser.
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now() + offset);
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, everyMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [offset, everyMs]);
  return now;
}

/** Fullscreen toggle, idle cursor hiding and a screen wake lock for the venue laptop. */
function useVenueScreen() {
  const [fullscreen, setFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), CURSOR_IDLE_MS);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("pointerdown", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("pointerdown", wake);
    };
  }, []);

  useEffect(() => {
    type Sentinel = { release: () => Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<Sentinel> } };
    if (!nav.wakeLock) return;
    let sentinel: Sentinel | null = null;
    const request = async () => {
      try {
        sentinel = await nav.wakeLock!.request("screen");
      } catch {
        sentinel = null;
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void request();
    };
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release().catch(() => {});
    };
  }, []);

  const enter = () => {
    void document.documentElement.requestFullscreen?.().catch(() => {});
  };
  return { fullscreen, idle, enter };
}

function TopBar({
  now,
  localNow,
  lastOk,
  error,
  showFullscreen,
  onFullscreen,
}: {
  now: number;
  localNow: number;
  lastOk: number | null;
  error: boolean;
  showFullscreen: boolean;
  onFullscreen: () => void;
}) {
  // `now` is server time; lastOk is the device clock, so compare against the device clock
  const fresh = lastOk !== null && localNow - lastOk < POLL_MS * 3;
  return (
    <header
      className="flex shrink-0 items-center justify-between gap-[1.5vw] px-[2vw]"
      style={{ height: "clamp(52px, 8vh, 96px)", borderBottom: `2px solid ${CARD_BORDER}` }}
    >
      <div className="flex min-w-0 items-center gap-[1vw]">
        <Image
          src="/brand/samp-cup-badge.png"
          alt="Samp Cup 2027"
          width={160}
          height={160}
          priority
          className="h-[clamp(40px,6.5vh,80px)] w-auto object-contain"
        />
        <span className="wordmark truncate" style={{ color: "#fff", fontSize: "clamp(22px, 3.6vh, 46px)" }}>
          SAMP CUP <span style={{ color: ORANGE }}>LIVE</span>
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-[1.5vw]">
        <span className="flex items-center gap-2" style={{ color: MUTED, fontSize: "clamp(12px, 1.6vh, 20px)" }}>
          <span
            className={fresh ? "animate-pulse" : ""}
            style={{
              width: "0.7em",
              height: "0.7em",
              borderRadius: 999,
              background: error ? "#F87171" : fresh ? GREEN : MUTED,
              display: "inline-block",
            }}
          />
          {error ? "Reconnecting" : "Live updates"}
        </span>
        <span
          className="font-bold tabular-nums"
          style={{ color: "#fff", fontSize: "clamp(20px, 3.4vh, 44px)" }}
          suppressHydrationWarning
        >
          {now ? clockFmt.format(new Date(now)) : ""}
        </span>
        {showFullscreen && (
          <button
            type="button"
            onClick={onFullscreen}
            className="rounded-full px-4 py-2 font-semibold"
            style={{ background: ORANGE, color: NAVY, fontSize: "clamp(12px, 1.6vh, 18px)" }}
          >
            Full screen
          </button>
        )}
      </div>
    </header>
  );
}

function Badge({ children, tone }: { children: React.ReactNode; tone: "orange" | "green" | "muted" | "white" }) {
  const styles = {
    orange: { background: ORANGE, color: NAVY },
    green: { background: "rgba(52,211,153,0.15)", color: GREEN },
    muted: { background: "rgba(154,166,200,0.15)", color: MUTED },
    white: { background: "#fff", color: NAVY },
  }[tone];
  return (
    <span
      className="inline-flex items-center gap-[0.4em] rounded-full font-extrabold tracking-wider whitespace-nowrap uppercase"
      style={{ ...styles, padding: "0.25em 0.8em" }}
    >
      {children}
    </span>
  );
}

function TeamSide({
  name,
  score,
  fouls,
  timeoutsLeft,
  bonus,
  align,
}: {
  name: string;
  score: number;
  fouls: number;
  timeoutsLeft: number;
  bonus: boolean;
  align: "left" | "right";
}) {
  const right = align === "right";
  return (
    <div className={`flex min-w-0 flex-col ${right ? "items-end text-right" : "items-start text-left"}`}>
      <span
        className="w-full font-bold"
        style={{
          fontSize: "min(8.5cqmin, 4.2cqw)",
          lineHeight: 1.1,
          display: "-webkit-box",
          WebkitLineClamp: 3,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
          textWrap: "balance",
        }}
      >
        {name}
      </span>
      <span
        className="font-display tabular-nums"
        style={{ fontSize: "min(30cqh, 14cqw)", lineHeight: 1, color: ORANGE, fontWeight: 900, fontStyle: "italic" }}
      >
        {score}
      </span>
      <span
        className={`mt-[1cqmin] flex flex-wrap items-center gap-[1.5cqmin] ${right ? "justify-end" : ""}`}
        style={{ fontSize: "5.2cqmin", color: MUTED }}
      >
        <span>Fouls {fouls}</span>
        <span>TO {timeoutsLeft}</span>
        {bonus && <Badge tone="orange">Bonus</Badge>}
      </span>
    </div>
  );
}

function GameCard({
  g,
  now,
  teamName,
  courtName,
}: {
  g: GameRow;
  now: number;
  teamName: (id: string | null) => string;
  courtName: (id: number | null) => string;
}) {
  const remaining = clockRemaining(
    { running: g.clock_running, anchorMs: g.clock_anchor ? Date.parse(g.clock_anchor) : null, remainingMs: g.clock_remaining_ms },
    now,
  );
  const review = g.status === "review";
  const stop = isStopClockTime(g.status, remaining);
  const bonus = bonusSides(g, remaining);
  const timeoutLeft = timeoutLeftMs(g, now, TIMEOUT_MS);
  const timeoutTeam =
    g.timeout_team_id === g.home_team_id ? teamName(g.home_team_id) : g.timeout_team_id === g.away_team_id ? teamName(g.away_team_id) : "";

  return (
    <article
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[2.5cqmin]"
      style={{ background: CARD, border: `2px solid ${CARD_BORDER}`, containerType: "size" }}
      data-testid="tv-game"
    >
      <div className="flex h-full flex-col p-[4cqmin]">
        <div className="flex items-center justify-between gap-[2cqmin]" style={{ fontSize: "5.5cqmin" }}>
          <span className="truncate font-bold" style={{ color: MUTED }}>
            {courtName(g.court_id)}
          </span>
          {review ? (
            <Badge tone="white">Review</Badge>
          ) : (
            <Badge tone="green">
              <span className="animate-pulse" style={{ width: "0.55em", height: "0.55em", borderRadius: 999, background: GREEN }} />
              Live
            </Badge>
          )}
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-[3cqmin]">
          <TeamSide
            name={teamName(g.home_team_id)}
            score={g.home_score}
            fouls={g.home_team_fouls}
            timeoutsLeft={timeoutsAvailable(g.home_timeouts_used)}
            bonus={bonus.home && !review}
            align="left"
          />
          <div className="flex flex-col items-center text-center">
            <span className="font-bold tracking-wider whitespace-nowrap uppercase" style={{ fontSize: "5.2cqmin", color: MUTED }}>
              {review ? "Under review" : periodLabel(g.status, g.period)}
            </span>
            {!review && (
              <span
                className="mt-[1cqmin] rounded-[2cqmin] font-mono font-bold tabular-nums"
                style={{
                  fontSize: "min(15cqmin, 8cqw)",
                  lineHeight: 1.1,
                  padding: "0.05em 0.3em",
                  background: stop ? ORANGE : "rgba(255,255,255,0.08)",
                  color: stop ? NAVY : "#fff",
                }}
                suppressHydrationWarning
              >
                {formatClock(remaining)}
              </span>
            )}
            {!review && !g.clock_running && remaining > 0 && (
              <span className="mt-[1cqmin] font-semibold uppercase" style={{ fontSize: "3.6cqmin", color: MUTED }}>
                Paused
              </span>
            )}
          </div>
          <TeamSide
            name={teamName(g.away_team_id)}
            score={g.away_score}
            fouls={g.away_team_fouls}
            timeoutsLeft={timeoutsAvailable(g.away_timeouts_used)}
            bonus={bonus.away && !review}
            align="right"
          />
        </div>

        {timeoutLeft > 0 && !review && (
          <div
            className="mt-[2cqmin] flex items-center justify-center gap-[3cqmin] rounded-[2cqmin] font-extrabold uppercase"
            style={{ background: ORANGE, color: NAVY, fontSize: "5.5cqmin", padding: "0.3em 0.6em" }}
            data-testid="tv-timeout"
          >
            <span className="min-w-0 text-center break-words">Timeout{timeoutTeam ? ` · ${timeoutTeam}` : ""}</span>
            <span className="font-mono tabular-nums" suppressHydrationWarning>
              {formatClock(timeoutLeft)}
            </span>
          </div>
        )}
      </div>
    </article>
  );
}

function MatchRow({
  g,
  teamName,
  courtName,
  final,
}: {
  g: GameRow;
  teamName: (id: string | null) => string;
  courtName: (id: number | null) => string;
  final?: boolean;
}) {
  return (
    <div
      className="flex min-w-0 items-center gap-[1.2vw] rounded-2xl px-[1.2vw] py-[1vh]"
      style={{ background: CARD, border: `2px solid ${CARD_BORDER}` }}
    >
      <div className="shrink-0 text-center" style={{ minWidth: "7vw" }}>
        <div className="font-bold tabular-nums" style={{ color: final ? MUTED : ORANGE, fontSize: "clamp(14px, 2.2vh, 30px)" }}>
          {final ? "Final" : formatSlotTime(g.slot_start)}
        </div>
        <div style={{ color: MUTED, fontSize: "clamp(11px, 1.5vh, 20px)" }}>{courtName(g.court_id)}</div>
      </div>
      <div className="min-w-0 flex-1 font-semibold" style={{ fontSize: "clamp(14px, 2.3vh, 32px)", lineHeight: 1.2 }}>
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 break-words">{teamName(g.home_team_id)}</span>
          {final && (
            <span className="font-display tabular-nums" style={{ color: g.home_score > g.away_score ? ORANGE : MUTED, fontWeight: 900 }}>
              {g.home_score}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 break-words" style={{ color: final ? undefined : MUTED }}>
            {final ? teamName(g.away_team_id) : `vs ${teamName(g.away_team_id)}`}
          </span>
          {final && (
            <span className="font-display tabular-nums" style={{ color: g.away_score > g.home_score ? ORANGE : MUTED, fontWeight: 900 }}>
              {g.away_score}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="wordmark mb-[1.2vh] uppercase" style={{ color: "#fff", fontSize: "clamp(18px, 3vh, 40px)" }}>
      {children}
    </h2>
  );
}

/** Full screen venue scoreboard: every game on court, plus what's next. */
export function TvBoard() {
  const offset = useServerOffset();
  const now = useNow(offset);
  const { board, teams, courts, lastOk, error } = useBoard();
  const screen = useVenueScreen();

  const teamName = useCallback((id: string | null) => (id && teams.get(id)) || "TBD", [teams]);
  const courtName = useCallback((id: number | null) => (id != null && courts.get(id)) || "Court", [courts]);
  const live = useMemo(() => sortForBoard(board.live, courtName), [board.live, courtName]);
  const { cols, rows } = gridFor(live.length);
  const showUpNextStrip = live.length > 0 && live.length < 6 && board.upcoming.length > 0;

  return (
    <div
      className="flex h-dvh w-full flex-col overflow-hidden"
      style={{ background: NAVY, color: "#fff", cursor: screen.idle ? "none" : "default" }}
    >
      <TopBar
        now={now}
        localNow={now - offset}
        lastOk={lastOk}
        error={error}
        showFullscreen={!screen.fullscreen && !screen.idle}
        onFullscreen={screen.enter}
      />

      {now === 0 ? (
        <main className="flex-1" />
      ) : live.length > 0 ? (
        <main className="flex min-h-0 flex-1 flex-col gap-[1.5vh] p-[1.5vh_1.5vw]">
          <div
            className="grid min-h-0 flex-1 gap-[1.2vh_1vw]"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
            }}
          >
            {live.map((g) => (
              <GameCard key={g.id} g={g} now={now} teamName={teamName} courtName={courtName} />
            ))}
          </div>
          {showUpNextStrip && (
            <section className="shrink-0">
              <SectionLabel>Up next</SectionLabel>
              <div
                className="grid gap-[1vw]"
                style={{ gridTemplateColumns: `repeat(${Math.min(4, board.upcoming.length)}, minmax(0, 1fr))` }}
              >
                {board.upcoming.slice(0, 4).map((g) => (
                  <MatchRow key={g.id} g={g} teamName={teamName} courtName={courtName} />
                ))}
              </div>
            </section>
          )}
        </main>
      ) : (
        <main className="grid min-h-0 flex-1 grid-cols-2 gap-[2vw] p-[3vh_2.5vw]">
          <section className="flex min-h-0 flex-col">
            <SectionLabel>Up next</SectionLabel>
            {board.upcoming.length ? (
              <div className="flex min-h-0 flex-col gap-[1.2vh] overflow-hidden">
                {board.upcoming.slice(0, 6).map((g) => (
                  <MatchRow key={g.id} g={g} teamName={teamName} courtName={courtName} />
                ))}
              </div>
            ) : (
              <p style={{ color: MUTED, fontSize: "clamp(16px, 2.6vh, 34px)" }}>No games scheduled right now.</p>
            )}
          </section>
          <section className="flex min-h-0 flex-col">
            <SectionLabel>Latest results</SectionLabel>
            {board.finals.length ? (
              <div className="flex min-h-0 flex-col gap-[1.2vh] overflow-hidden">
                {board.finals.slice(0, 6).map((g) => (
                  <MatchRow key={g.id} g={g} teamName={teamName} courtName={courtName} final />
                ))}
              </div>
            ) : (
              <p style={{ color: MUTED, fontSize: "clamp(16px, 2.6vh, 34px)" }}>Results will show here.</p>
            )}
          </section>
        </main>
      )}
    </div>
  );
}

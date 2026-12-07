"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { useServerOffset } from "@/lib/live/hooks";
import { formatSlotTime, isRunningLate, periodLabel, timeoutLeftMs, TOURNAMENT_TZ } from "@/lib/live/derive";
import { GAME_COLUMNS, type GameRow } from "@/lib/live/types";
import {
  clockRemaining,
  formatClock,
  isStopClockTime,
  TIMEOUT_MS,
  timeoutsAvailable,
} from "@/lib/tournament/clock";
import { bonusSides, gameProgress, gridFor, isOnCourt, nextOnCourt, pickTiles, sortForBoard } from "./shape";

const POLL_MS = 3_000;
const LOOKUP_REFRESH_MS = 60_000;
const CURSOR_IDLE_MS = 3_000;
const NAVY = "#0A0F24";
const CARD = "#141B3A";
const CARD_BORDER = "#26305A";
const ORANGE = "#F2762E";
const MUTED = "#9AA6C8";
const GREEN = "#34D399";

/** Games on court, and scheduled games (soonest first) for the upcoming tiles and "Next here" lines. */
type Board = { live: GameRow[]; scheduled: GameRow[] };
const EMPTY: Board = { live: [], scheduled: [] };
/** Enough scheduled games to find the next one on every court. */
const SCHEDULED_LIMIT = 40;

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
      const [live, scheduled] = await Promise.all([
        supabase.from("games").select(GAME_COLUMNS).not("status", "in", "(scheduled,final)"),
        supabase
          .from("games")
          .select(GAME_COLUMNS)
          .eq("status", "scheduled")
          .not("home_team_id", "is", null)
          .not("away_team_id", "is", null)
          .order("slot_start", { ascending: true, nullsFirst: false })
          .limit(SCHEDULED_LIMIT),
      ]);
      if (live.error || scheduled.error) {
        setError(true);
        return;
      }
      setBoard({
        live: (live.data as unknown as GameRow[]).filter((g) => isOnCourt(g.status)),
        scheduled: scheduled.data as unknown as GameRow[],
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

const YELLOW = "#FACC15";

function TeamRow({
  name,
  score,
  fouls,
  timeoutsLeft,
  bonus,
  showScore,
  winning,
}: {
  name: string;
  score?: number;
  fouls?: number;
  timeoutsLeft?: number;
  bonus?: boolean;
  showScore: boolean;
  winning?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-[3cqmin]">
      <div className="min-w-0 flex-1">
        <p className="font-bold break-words" style={{ fontSize: "min(13cqmin, 6.5cqw)", lineHeight: 1.25 }}>
          {name}
        </p>
        {showScore && (
          <p className="flex flex-wrap items-center gap-[2cqmin]" style={{ fontSize: "5cqmin", color: MUTED, marginTop: "0.6cqmin" }}>
            <span>Fouls {fouls}</span>
            <span>TO {timeoutsLeft}</span>
            {bonus && <Badge tone="orange">Bonus</Badge>}
          </p>
        )}
      </div>
      {showScore && (
        <span
          className="shrink-0 font-display tabular-nums"
          style={{ fontSize: "min(17cqmin, 9cqw)", lineHeight: 1, color: winning ? ORANGE : "#fff", fontWeight: 900, fontStyle: "italic" }}
        >
          {score}
        </span>
      )}
    </div>
  );
}

/**
 * Time left in the game: the bar starts full and drains from right to left,
 * passing the halftime dot in the middle at the end of the 1st half. Overtime
 * gets a bar of its own.
 */
function TimeBar({ fraction, halftimeDot }: { fraction: number; halftimeDot: boolean }) {
  return (
    <div
      className="relative min-w-0 flex-1"
      style={{ height: "2.2cqmin", borderRadius: 999, background: "rgba(255,255,255,0.12)" }}
      role="progressbar"
      aria-label="Time left in the game"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round((1 - fraction) * 100)}
      data-testid="tv-timebar"
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          width: `${(1 - fraction) * 100}%`,
          borderRadius: 999,
          background: `linear-gradient(90deg, ${YELLOW}, ${ORANGE})`,
          transition: "width 0.25s linear",
        }}
      />
      {halftimeDot && (
        <span
          title="Halftime"
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: "4.2cqmin",
            height: "4.2cqmin",
            transform: "translate(-50%, -50%)",
            borderRadius: 999,
            background: fraction <= 0.5 ? "#fff" : NAVY,
            border: "0.7cqmin solid #fff",
          }}
        />
      )}
    </div>
  );
}

function TileShell({
  children,
  accent,
  testId,
}: {
  children: React.ReactNode;
  accent: string;
  testId: string;
}) {
  return (
    <article
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[2.5cqmin]"
      style={{ background: CARD, border: `2px solid ${CARD_BORDER}`, borderTop: `0.8vh solid ${accent}`, containerType: "size" }}
      data-testid={testId}
    >
      <div className="flex h-full min-h-0 flex-col gap-[2cqmin] p-[3.5cqmin_4cqmin]">{children}</div>
    </article>
  );
}

function LiveTile({
  g,
  now,
  next,
  teamName,
  courtName,
}: {
  g: GameRow;
  now: number;
  next: GameRow | null;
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
  const progress = review ? null : gameProgress(g.status, remaining);
  const timeoutLeft = timeoutLeftMs(g, now, TIMEOUT_MS);
  const timeoutTeam =
    g.timeout_team_id === g.home_team_id ? teamName(g.home_team_id) : g.timeout_team_id === g.away_team_id ? teamName(g.away_team_id) : "";

  return (
    <TileShell accent={review ? "#fff" : ORANGE} testId="tv-game">
      <div className="flex items-center justify-between gap-[2cqmin]" style={{ fontSize: "5.2cqmin" }}>
        <span className="flex min-w-0 items-center gap-[4cqmin]">
          <span className="wordmark truncate uppercase" style={{ color: "#fff", fontSize: "8.5cqmin" }}>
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
        </span>
        <span className="font-bold tracking-wider whitespace-nowrap uppercase" style={{ color: MUTED, fontSize: "4.4cqmin" }}>
          {review ? "Under review" : periodLabel(g.status, g.period)}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col justify-center gap-[6cqmin]">
        <TeamRow
          name={teamName(g.home_team_id)}
          score={g.home_score}
          fouls={g.home_team_fouls}
          timeoutsLeft={timeoutsAvailable(g.home_timeouts_used)}
          bonus={bonus.home && !review}
          showScore
          winning={g.home_score > g.away_score}
        />
        <TeamRow
          name={teamName(g.away_team_id)}
          score={g.away_score}
          fouls={g.away_team_fouls}
          timeoutsLeft={timeoutsAvailable(g.away_timeouts_used)}
          bonus={bonus.away && !review}
          showScore
          winning={g.away_score > g.home_score}
        />
      </div>

      {timeoutLeft > 0 && !review ? (
        <div
          className="flex items-center justify-center gap-[3cqmin] rounded-[2cqmin] font-extrabold uppercase"
          style={{ background: ORANGE, color: NAVY, fontSize: "5.2cqmin", padding: "0.3em 0.6em" }}
          data-testid="tv-timeout"
        >
          <span className="min-w-0 text-center break-words">Timeout{timeoutTeam ? ` · ${timeoutTeam}` : ""}</span>
          <span className="font-mono tabular-nums" suppressHydrationWarning>
            {formatClock(timeoutLeft)}
          </span>
        </div>
      ) : (
        !review && (
          <div className="flex items-center gap-[3cqmin]">
            <span
              className="shrink-0 rounded-[1.5cqmin] font-mono font-bold tabular-nums"
              style={{
                fontSize: "min(9cqmin, 5cqw)",
                lineHeight: 1.1,
                padding: "0 0.25em",
                background: stop ? ORANGE : "transparent",
                color: stop ? NAVY : "#fff",
              }}
              data-testid="tv-clock"
              suppressHydrationWarning
            >
              {formatClock(remaining)}
            </span>
            {progress && <TimeBar fraction={progress.fraction} halftimeDot={progress.halftimeDot} />}
            {!g.clock_running && remaining > 0 && (
              <span className="shrink-0 font-semibold uppercase" style={{ fontSize: "3.8cqmin", color: MUTED }}>
                Paused
              </span>
            )}
          </div>
        )
      )}

      {next && (
        <p
          className="break-words"
          style={{ fontSize: "4.8cqmin", color: MUTED, lineHeight: 1.2, borderTop: `1px solid ${CARD_BORDER}`, paddingTop: "1.6cqmin" }}
          data-testid="tv-next-here"
        >
          <span className="font-bold" style={{ color: "#fff" }}>
            Next here {formatSlotTime(next.slot_start)}
          </span>
          {" · "}
          {teamName(next.home_team_id)} v {teamName(next.away_team_id)}
        </p>
      )}
    </TileShell>
  );
}

/** Upcoming games count as "starting soon" inside this window before their start. */
const SOON_MS = 5 * 60_000;

function UpcomingTile({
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
  const late = isRunningLate(g, now);
  const start = g.slot_start ? Date.parse(g.slot_start) : NaN;
  const soon = !late && !Number.isNaN(start) && start - now <= SOON_MS;
  return (
    <TileShell accent={late ? YELLOW : CARD_BORDER} testId="tv-upcoming">
      <div className="flex items-center justify-between gap-[2cqmin]" style={{ fontSize: "5.2cqmin" }}>
        <span className="flex min-w-0 items-center gap-[4cqmin]">
          <span className="wordmark truncate uppercase" style={{ color: "#fff", fontSize: "8.5cqmin" }}>
            {courtName(g.court_id)}
          </span>
          <Badge tone="muted">Next</Badge>
        </span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-[6cqmin]">
        <TeamRow name={teamName(g.home_team_id)} showScore={false} />
        <TeamRow name={teamName(g.away_team_id)} showScore={false} />
      </div>
      <div className="flex flex-wrap items-center gap-[2.5cqmin]">
        <span
          className="font-bold tabular-nums"
          style={{ fontSize: "min(9cqmin, 5cqw)", lineHeight: 1.1, color: late ? YELLOW : "#fff" }}
          data-testid="tv-upcoming-time"
        >
          {formatSlotTime(g.slot_start) || "Time TBD"}
        </span>
        {late ? (
          <span
            className="rounded-full font-extrabold tracking-wider whitespace-nowrap uppercase"
            style={{ background: YELLOW, color: NAVY, fontSize: "4.4cqmin", padding: "0.25em 0.8em" }}
            data-testid="tv-running-late"
          >
            Running late
          </span>
        ) : (
          soon && (
            <span
              className="rounded-full font-extrabold tracking-wider whitespace-nowrap uppercase"
              style={{ background: "rgba(250,204,21,0.15)", color: YELLOW, fontSize: "4.4cqmin", padding: "0.25em 0.8em" }}
              data-testid="tv-starting-soon"
            >
              Starting soon
            </span>
          )
        )}
      </div>
    </TileShell>
  );
}

/** Full screen venue scoreboard: up to 6 games on court plus the next games to start, 9 tiles in all. */
export function TvBoard() {
  const offset = useServerOffset();
  const now = useNow(offset);
  const { board, teams, courts, lastOk, error } = useBoard();
  const screen = useVenueScreen();

  const teamName = useCallback((id: string | null) => (id && teams.get(id)) || "TBD", [teams]);
  const courtName = useCallback((id: number | null) => (id != null && courts.get(id)) || "Court", [courts]);
  const tiles = useMemo(
    () => pickTiles(sortForBoard(board.live, courtName), board.scheduled),
    [board.live, board.scheduled, courtName],
  );
  const total = tiles.live.length + tiles.upcoming.length;
  const { cols, rows } = gridFor(total);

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
      ) : total > 0 ? (
        <main
          className="grid min-h-0 flex-1 gap-[1.4vh_1vw] p-[1.5vh_1.5vw]"
          style={{
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          }}
        >
          {tiles.live.map((g) => (
            <LiveTile
              key={g.id}
              g={g}
              now={now}
              next={nextOnCourt(g, board.scheduled)}
              teamName={teamName}
              courtName={courtName}
            />
          ))}
          {tiles.upcoming.map((g) => (
            <UpcomingTile key={g.id} g={g} now={now} teamName={teamName} courtName={courtName} />
          ))}
        </main>
      ) : (
        <main className="grid min-h-0 flex-1 place-items-center p-[3vh_2.5vw]">
          <p style={{ color: MUTED, fontSize: "clamp(18px, 3vh, 40px)" }}>No games scheduled right now.</p>
        </main>
      )}

      <footer
        className="shrink-0 text-center font-semibold tracking-wide"
        style={{ color: MUTED, fontSize: "clamp(14px, 2.2vh, 30px)", padding: "0 2vw 1.4vh" }}
        data-testid="tv-footer"
      >
        Follow every court on your phone at <span style={{ color: "#fff" }}>sampcup.com</span>
      </footer>
    </div>
  );
}

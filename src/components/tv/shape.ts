import type { GameRow } from "@/lib/live/types";
import { foulPenalty, PHASE_MS, type Phase } from "@/lib/tournament/clock";

/** Grid columns and rows for the number of live games on screen. */
export function gridFor(count: number): { cols: number; rows: number } {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 2, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 6) return { cols: 3, rows: 2 };
  if (count <= 9) return { cols: 3, rows: 3 };
  const cols = 4;
  return { cols, rows: Math.ceil(count / cols) };
}

/** Games that belong in the main live grid: anything started and not yet final. */
export function isOnCourt(status: Phase): boolean {
  return status !== "scheduled" && status !== "final";
}

/** Court order first (Court 1, Court 2, ... Court 10), then start time. */
export function sortForBoard<G extends Pick<GameRow, "court_id" | "slot_start">>(
  games: G[],
  courtName: (id: number | null) => string,
): G[] {
  const num = (s: string) => {
    const m = /(\d+)/.exec(s);
    return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
  };
  return [...games].sort(
    (a, b) =>
      num(courtName(a.court_id)) - num(courtName(b.court_id)) ||
      courtName(a.court_id).localeCompare(courtName(b.court_id)) ||
      (a.slot_start ?? "").localeCompare(b.slot_start ?? ""),
  );
}

/** Whether each side is shooting bonus free throws on ground fouls right now. */
export function bonusSides(
  g: Pick<GameRow, "status" | "home_team_fouls" | "away_team_fouls">,
  remainingMs: number,
): { home: boolean; away: boolean } {
  return {
    home: foulPenalty(g.status, g.away_team_fouls, remainingMs) !== "none",
    away: foulPenalty(g.status, g.home_team_fouls, remainingMs) !== "none",
  };
}

export const BOARD_TILES = 9;
export const MIN_UPCOMING_TILES = 3;

/**
 * Which games fill the 9 tiles: up to 6 games on court plus the next 3 to
 * start. With fewer games on court, more upcoming games fill the gap; with
 * fewer upcoming games, more games on court can show.
 */
export function pickTiles<G>(live: G[], upcoming: G[], total = BOARD_TILES): { live: G[]; upcoming: G[] } {
  const upCount = Math.min(upcoming.length, Math.max(MIN_UPCOMING_TILES, total - live.length));
  const liveCount = Math.min(live.length, total - upCount);
  return { live: live.slice(0, liveCount), upcoming: upcoming.slice(0, total - liveCount) };
}

/** The next scheduled game on the same court (soonest start), or null. */
export function nextOnCourt<G extends Pick<GameRow, "id" | "court_id" | "slot_start">>(game: G, scheduled: G[]): G | null {
  if (game.court_id == null) return null;
  let best: G | null = null;
  for (const s of scheduled) {
    if (s.id === game.id || s.court_id !== game.court_id || !s.slot_start) continue;
    if (!best || s.slot_start < (best.slot_start ?? "")) best = s;
  }
  return best;
}

/**
 * How far along the game is, for the time bar. Regulation (1st half + 2nd
 * half) fills 0 to 1, with halftime held at the halfway dot. An overtime
 * period gets a bar of its own with no dot. Null when there's no bar to show.
 */
export function gameProgress(status: Phase, remainingMs: number): { fraction: number; halftimeDot: boolean } | null {
  const h1 = PHASE_MS.half1 ?? 0;
  const h2 = PHASE_MS.half2 ?? 0;
  const regulation = h1 + h2 || 1;
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  switch (status) {
    case "half1":
      return { fraction: clamp((h1 - remainingMs) / regulation), halftimeDot: true };
    case "halftime":
      return { fraction: clamp(h1 / regulation), halftimeDot: true };
    case "half2":
      return { fraction: clamp((h1 + h2 - remainingMs) / regulation), halftimeDot: true };
    case "overtime": {
      const ot = PHASE_MS.overtime ?? 1;
      return { fraction: clamp((ot - remainingMs) / ot), halftimeDot: false };
    }
    default:
      return null;
  }
}

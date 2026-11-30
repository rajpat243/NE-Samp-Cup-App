import type { GameRow } from "@/lib/live/types";
import { foulPenalty, type Phase } from "@/lib/tournament/clock";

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

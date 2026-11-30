import type { Phase } from "@/lib/tournament/clock";

/** A row of public.games as the live screens use it. */
export type GameRow = {
  id: string;
  phase: "regular" | "playoff";
  round: number | null;
  court_id: number | null;
  slot_start: string | null;
  home_team_id: string | null;
  away_team_id: string | null;
  status: Phase;
  period: number;
  home_score: number;
  away_score: number;
  clock_running: boolean;
  clock_anchor: string | null;
  clock_remaining_ms: number;
  home_timeouts_used: number;
  away_timeouts_used: number;
  home_team_fouls: number;
  away_team_fouls: number;
  /** Set while a timeout is running; cleared when the clock restarts or the phase changes. */
  timeout_team_id?: string | null;
  timeout_started_at?: string | null;
  finalized_at: string | null;
  updated_at?: string;
};

export const GAME_COLUMNS =
  "id, phase, round, court_id, slot_start, home_team_id, away_team_id, status, period, home_score, away_score, clock_running, clock_anchor, clock_remaining_ms, home_timeouts_used, away_timeouts_used, home_team_fouls, away_team_fouls, timeout_team_id, timeout_started_at, finalized_at, updated_at";

export type StatKind = "pts" | "reb" | "stl" | "blk" | "pf" | "tech" | "flagrant";

export type StatEvent = {
  id: number;
  game_id: string;
  player_id: string;
  team_id: string;
  kind: StatKind;
  value: number;
  period: number;
  created_at: string;
  voided_at: string | null;
};

export const EVENT_COLUMNS = "id, game_id, player_id, team_id, kind, value, period, created_at, voided_at";

export type RosterPlayer = { id: string; firstName: string; lastName: string; bkmsId: string };
export type TeamSide = { id: string; name: string; players: RosterPlayer[] };

export type Duty = "ref" | "stats" | "clock";
export type Official = { profileId: string; name: string; duty: Duty };

/** Everything the live screens need for one game, loaded on the server. */
export type GameBundle = {
  game: GameRow;
  court: string | null;
  home: TeamSide | null;
  away: TeamSide | null;
  events: StatEvent[];
  officials: Official[];
};

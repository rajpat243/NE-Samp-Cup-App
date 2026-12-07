import { playerStatus, type Phase } from "../tournament/clock";
import type { Duty, GameRow, Official, StatEvent, TeamSide } from "./types";

export type PlayerLine = {
  id: string;
  name: string;
  pts: number;
  reb: number;
  stl: number;
  blk: number;
  pf: number;
  tech: number;
  flagrant: number;
  status: "ok" | "fouled_out" | "ejected";
};

export function playerName(p: { firstName: string; lastName: string }) {
  return `${p.firstName} ${p.lastName}`.trim();
}

/** Short name for tight spaces: "Dhruv P." */
export function shortName(p: { firstName: string; lastName: string }) {
  const last = p.lastName.trim();
  return last ? `${p.firstName.trim()} ${last.charAt(0)}.` : p.firstName.trim();
}

/** Box score for one team, built from the (non voided) stat events. Roster order is kept. */
export function boxScore(team: TeamSide, events: StatEvent[]): PlayerLine[] {
  return team.players.map((p) => {
    const mine = events.filter((e) => e.player_id === p.id && !e.voided_at);
    const count = (k: StatEvent["kind"]) => mine.filter((e) => e.kind === k).length;
    const line = {
      id: p.id,
      name: shortName(p),
      pts: mine.filter((e) => e.kind === "pts").reduce((s, e) => s + e.value, 0),
      reb: count("reb"),
      stl: count("stl"),
      blk: count("blk"),
      pf: count("pf"),
      tech: count("tech"),
      flagrant: count("flagrant"),
    };
    return { ...line, status: playerStatus({ personal: line.pf, technical: line.tech, flagrant: line.flagrant }) };
  });
}

export function teamTotals(lines: PlayerLine[]) {
  return lines.reduce(
    (t, l) => ({ pts: t.pts + l.pts, reb: t.reb + l.reb, stl: t.stl + l.stl, blk: t.blk + l.blk, pf: t.pf + l.pf }),
    { pts: 0, reb: 0, stl: 0, blk: 0, pf: 0 },
  );
}

const KIND_TEXT: Record<StatEvent["kind"], string> = {
  pts: "",
  reb: "Rebound",
  stl: "Steal",
  blk: "Block",
  pf: "Personal foul",
  tech: "Technical foul",
  flagrant: "Flagrant foul",
};

export function describeEvent(e: Pick<StatEvent, "kind" | "value">): string {
  if (e.kind === "pts") return e.value === 1 ? "Free throw" : `${e.value} pointer`;
  return KIND_TEXT[e.kind];
}

/** "+2" for points, otherwise the short stat code. */
export function eventBadge(e: Pick<StatEvent, "kind" | "value">): string {
  if (e.kind === "pts") return `+${e.value}`;
  return { reb: "REB", stl: "STL", blk: "BLK", pf: "PF", tech: "T", flagrant: "FLG" }[e.kind];
}

/** Newest first, voided entries dropped. */
export function recentPlays(events: StatEvent[], limit = 10): StatEvent[] {
  return events
    .filter((e) => !e.voided_at)
    .sort((a, b) => b.id - a.id)
    .slice(0, limit);
}

/** Merges an inserted or updated event into the list by id, keeping id order. */
export function upsertEvent(events: StatEvent[], ev: StatEvent): StatEvent[] {
  const i = events.findIndex((e) => e.id === ev.id);
  if (i === -1) return [...events, ev].sort((a, b) => a.id - b.id);
  const next = events.slice();
  next[i] = ev;
  return next;
}

/** Keeps the newer of two copies of the game row (Realtime and RPC replies can race). */
export function newerGame(current: GameRow, incoming: GameRow): GameRow {
  if (!current.updated_at || !incoming.updated_at) return incoming;
  return Date.parse(incoming.updated_at) >= Date.parse(current.updated_at) ? incoming : current;
}

export function periodLabel(status: Phase, period: number): string {
  switch (status) {
    case "scheduled":
      return "Not started";
    case "shootaround":
      return "Shoot around";
    case "half1":
      return "1st half";
    case "halftime":
      return "Halftime";
    case "half2":
      return "2nd half";
    case "ot_shootaround":
      return period > 3 ? `Shoot around before OT${period - 1}` : "Shoot around before OT";
    case "overtime":
      return period > 3 ? `OT${period - 2}` : "Overtime";
    case "review":
      return "Score review";
    case "final":
      return "Final";
  }
}

export type CardStatus = "live" | "review" | "upcoming" | "final";
export function cardStatus(status: Phase): CardStatus {
  if (status === "final") return "final";
  if (status === "scheduled") return "upcoming";
  if (status === "review") return "review";
  return "live";
}

/** Label for the clock keeper's "next phase" button. */
export function advanceLabel(status: Phase, tied: boolean): string | null {
  switch (status) {
    case "scheduled":
    case "shootaround":
      return "Start 1st half";
    case "half1":
      return "End 1st half";
    case "halftime":
      return "Start 2nd half";
    case "half2":
      return tied ? "End regulation (tied, go to OT)" : "End regulation";
    case "ot_shootaround":
      return "Start overtime";
    case "overtime":
      return tied ? "End OT (tied, another OT)" : "End overtime";
    default:
      return null;
  }
}

export type CourtOfficialRow = { court_id: number; profile_id: string; duty: Duty };
export type GameOfficialRow = { game_id: string; profile_id: string; duty: Duty };

/**
 * Officials for a game: per game overrides replace the court crew entirely
 * (same rule as is_game_official in the database).
 */
export function officialsFor(
  game: Pick<GameRow, "id" | "court_id">,
  courtOfficials: CourtOfficialRow[],
  gameOfficials: GameOfficialRow[],
): { profileId: string; duty: Duty }[] {
  const overrides = gameOfficials.filter((o) => o.game_id === game.id);
  if (overrides.length) return overrides.map((o) => ({ profileId: o.profile_id, duty: o.duty }));
  return courtOfficials
    .filter((o) => o.court_id === game.court_id)
    .map((o) => ({ profileId: o.profile_id, duty: o.duty }));
}

/** Duties the member holds for a game. */
export function dutiesFor(
  game: Pick<GameRow, "id" | "court_id">,
  profileId: string,
  courtOfficials: CourtOfficialRow[],
  gameOfficials: GameOfficialRow[],
): Duty[] {
  return officialsFor(game, courtOfficials, gameOfficials)
    .filter((o) => o.profileId === profileId)
    .map((o) => o.duty);
}

export type AssignmentGroup<G> = { current: G[]; upcoming: G[]; past: G[] };

/** Splits games into in progress, not started (by start time) and finished. */
export function groupAssignments<G extends Pick<GameRow, "status" | "slot_start">>(games: G[]): AssignmentGroup<G> {
  const byStart = (a: G, b: G) => (Date.parse(a.slot_start ?? "") || 0) - (Date.parse(b.slot_start ?? "") || 0);
  return {
    current: games.filter((g) => g.status !== "scheduled" && g.status !== "final").sort(byStart),
    upcoming: games.filter((g) => g.status === "scheduled").sort(byStart),
    past: games.filter((g) => g.status === "final").sort((a, b) => byStart(b, a)),
  };
}

/** Tournament is in New England; render times the same on the server (UTC) and every phone. */
export const TOURNAMENT_TZ = "America/New_York";
const timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: TOURNAMENT_TZ });

export function formatSlotTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : timeFmt.format(d);
}

export function officialNames(officials: Official[], duty: Duty) {
  return officials.filter((o) => o.duty === duty).map((o) => o.name);
}

/** Milliseconds left in the running timeout (0 when none), measured on the server's clock. */
export function timeoutLeftMs(
  game: { timeout_started_at?: string | null },
  serverNowMs: number,
  timeoutMs = 30_000,
): number {
  if (!game.timeout_started_at) return 0;
  const started = Date.parse(game.timeout_started_at);
  if (Number.isNaN(started)) return 0;
  return Math.max(0, Math.min(timeoutMs, started + timeoutMs - serverNowMs));
}

/**
 * A game is running late when it's still "scheduled" more than 5 minutes
 * after its scheduled start (a few minutes' slack is normal). Shown in yellow on game
 * cards and the TV board so admins can see delays at a glance.
 */
export const RUNNING_LATE_GRACE_MS = 5 * 60_000;

export function isRunningLate(
  game: { status: string; slot_start?: string | null; home_team_id?: string | null; away_team_id?: string | null },
  nowMs: number,
): boolean {
  if (game.status !== "scheduled" || !game.slot_start) return false;
  const start = Date.parse(game.slot_start);
  return !Number.isNaN(start) && nowMs > start + RUNNING_LATE_GRACE_MS;
}

/**
 * Which side won a finished game, or null if it isn't final yet (or the
 * scores are level, which a final game shouldn't be). Used to light up the
 * winner and dull the loser wherever a final score is shown.
 */
export function winnerSide(status: string, homeScore: number | null | undefined, awayScore: number | null | undefined): "home" | "away" | null {
  if (status !== "final" || homeScore == null || awayScore == null || homeScore === awayScore) return null;
  return homeScore > awayScore ? "home" : "away";
}

/** "win", "loss" or null (no result yet) for one side of a game. */
export function sideResult(winner: "home" | "away" | null, side: "home" | "away"): "win" | "loss" | null {
  return winner === null ? null : winner === side ? "win" : "loss";
}

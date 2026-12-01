/**
 * Game flow from the official NE Samp Cup 2027 rules:
 * Two 7:00 halves (no pregame shoot around), 2:00 halftime.
 * Tied after regulation: 1:00 shoot around, then 2:00 overtime, repeated.
 */
export type Phase =
  | "scheduled"
  | "shootaround"
  | "half1"
  | "halftime"
  | "half2"
  | "ot_shootaround"
  | "overtime"
  | "review"
  | "final";

export const PHASE_MS: Partial<Record<Phase, number>> = {
  shootaround: 60_000,
  half1: 7 * 60_000,
  halftime: 2 * 60_000,
  half2: 7 * 60_000,
  ot_shootaround: 60_000,
  overtime: 2 * 60_000,
};

export const TIMEOUT_MS = 30_000;
export const STOP_CLOCK_MS = 2 * 60_000;
export const SHOT_CLOCK_MS = 24_000;
export const TEAM_FOUL_LIMIT = 5;
export const PERSONAL_FOUL_LIMIT = 5;

export type ClockState = {
  running: boolean;
  /** Server time (ms since epoch) when the clock was last started. */
  anchorMs: number | null;
  /** Remaining time at the anchor (or now, if paused). */
  remainingMs: number;
};

/** Remaining ms at `serverNowMs`. Clients pass Date.now() + their measured server offset. */
export function clockRemaining(state: ClockState, serverNowMs: number): number {
  if (!state.running || state.anchorMs == null) return Math.max(0, state.remainingMs);
  return Math.max(0, state.remainingMs - (serverNowMs - state.anchorMs));
}

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export const isPlayingPhase = (p: Phase) => p === "half1" || p === "half2" || p === "overtime";

/** Rules: clock runs continuously except in the final two minutes of a half or OT. */
export function isStopClockTime(phase: Phase, remainingMs: number): boolean {
  return isPlayingPhase(phase) && remainingMs <= STOP_CLOCK_MS;
}

/** Next phase when the current one ends. Ties after half2 or overtime go to more overtime. */
export function nextPhase(phase: Phase, homeScore: number, awayScore: number): Phase {
  switch (phase) {
    case "scheduled": // no pregame shoot around: games start straight into the 1st half
    case "shootaround":
      return "half1";
    case "half1":
      return "halftime";
    case "halftime":
      return "half2";
    case "half2":
    case "overtime":
      return homeScore === awayScore ? "overtime" : "review"; // no shoot around before OT
    case "ot_shootaround": // legacy phase, kept so an in progress game can still move on
      return "overtime";
    case "review":
      return "final";
    case "final":
      return "final";
  }
}

/**
 * Timeouts per team: 1 in each half and 1 in each overtime period.
 * Unused timeouts do not carry over.
 */
export const TIMEOUTS_PER_PERIOD = 1;
export function timeoutsAvailable(usedThisPeriod: number): number {
  return Math.max(0, TIMEOUTS_PER_PERIOD - usedThisPeriod);
}

export type FreeThrowRule = "none" | "one_and_one" | "two_shots";

/**
 * What a non shooting foul gives the fouled team.
 * Regulation: from the 6th team foul of a half, 1 and 1.
 * Overtime: every foul is 1 and 1, and 2 shots in the final 30 seconds.
 */
export function foulPenalty(phase: Phase, opponentTeamFoulsThisPeriod: number, remainingMs: number): FreeThrowRule {
  if (phase === "overtime") return remainingMs <= 30_000 ? "two_shots" : "one_and_one";
  return opponentTeamFoulsThisPeriod > TEAM_FOUL_LIMIT ? "one_and_one" : "none";
}

export type PlayerFoulState = { personal: number; technical: number; flagrant: number };

export function playerStatus(f: PlayerFoulState): "ok" | "fouled_out" | "ejected" {
  if (f.flagrant > 0 || f.technical >= 2) return "ejected";
  if (f.personal >= PERSONAL_FOUL_LIMIT) return "fouled_out";
  return "ok";
}

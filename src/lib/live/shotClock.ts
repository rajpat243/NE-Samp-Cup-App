import { SHOT_CLOCK_MS } from "../tournament/clock";

/** Local only shot clock for referees: same anchor model as the game clock. */
export type ShotClock = { running: boolean; anchorMs: number | null; remainingMs: number };

export const freshShotClock = (ms = SHOT_CLOCK_MS): ShotClock => ({ running: false, anchorMs: null, remainingMs: ms });

export function shotRemaining(s: ShotClock, now: number): number {
  if (!s.running || s.anchorMs == null) return Math.max(0, s.remainingMs);
  return Math.max(0, s.remainingMs - (now - s.anchorMs));
}

export function shotStart(s: ShotClock, now: number): ShotClock {
  if (s.running || shotRemaining(s, now) === 0) return s;
  return { running: true, anchorMs: now, remainingMs: s.remainingMs };
}

export function shotPause(s: ShotClock, now: number): ShotClock {
  if (!s.running) return s;
  return { running: false, anchorMs: null, remainingMs: shotRemaining(s, now) };
}

/** Reset to 24 (or another value). Keeps running if it was running, like a real shot clock. */
export function shotReset(s: ShotClock, now: number, ms = SHOT_CLOCK_MS): ShotClock {
  return s.running ? { running: true, anchorMs: now, remainingMs: ms } : freshShotClock(ms);
}

/** "24", "9", and tenths under 5 seconds: "4.3". */
export function formatShot(ms: number): string {
  if (ms <= 0) return "0";
  if (ms < 5000) return (Math.floor(ms / 100) / 10).toFixed(1);
  return String(Math.ceil(ms / 1000));
}

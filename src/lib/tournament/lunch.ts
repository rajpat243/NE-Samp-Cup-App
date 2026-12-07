/**
 * Suggested lunch times. Lunch is served in a rolling window, so each team
 * gets pointed at the biggest gap between its games that falls inside that
 * window and is long enough to eat.
 */

export type LunchWindow = { start: string; end: string };

export type LunchSuggestion =
  | {
      kind: "gap";
      /** ISO start and end of the suggested lunch break (clipped to the window). */
      start: string;
      end: string;
      /** Start of the game right before the break, if any. */
      afterGame: string | null;
      /** Start of the game right after the break, if any. */
      beforeGame: string | null;
    }
  | { kind: "none" };

const MIN = 60_000;

/**
 * `gameStarts` are the team's scheduled start times (ISO), as currently set,
 * so delays and edits are reflected. Games are `slotMinutes` long. Returns
 * null when there's no lunch window set.
 */
export function suggestLunch(
  gameStarts: (string | null | undefined)[],
  window: LunchWindow | null,
  { slotMinutes = 20, minGapMinutes = 30 }: { slotMinutes?: number; minGapMinutes?: number } = {},
): LunchSuggestion | null {
  if (!window) return null;
  const wStart = Date.parse(window.start);
  const wEnd = Date.parse(window.end);
  if (Number.isNaN(wStart) || Number.isNaN(wEnd) || wEnd <= wStart) return null;

  const starts = gameStarts
    .map((s) => (s ? Date.parse(s) : NaN))
    .filter((t) => !Number.isNaN(t))
    .sort((a, b) => a - b);

  // Free time around and between games, with the games on either side.
  type Free = { from: number; to: number; afterGame: number | null; beforeGame: number | null };
  const free: Free[] = [];
  let cursor = -Infinity;
  let prev: number | null = null;
  for (const s of starts) {
    if (s > cursor) free.push({ from: cursor, to: s, afterGame: prev, beforeGame: s });
    cursor = Math.max(cursor, s + slotMinutes * MIN);
    prev = s;
  }
  free.push({ from: cursor, to: Infinity, afterGame: prev, beforeGame: null });

  let best: Free | null = null;
  for (const f of free) {
    const from = Math.max(f.from, wStart);
    const to = Math.min(f.to, wEnd);
    if (to - from < minGapMinutes * MIN) continue;
    if (!best || to - from > best.to - best.from) best = { ...f, from, to };
  }
  if (!best) return { kind: "none" };
  const iso = (t: number | null) => (t === null ? null : new Date(t).toISOString());
  return {
    kind: "gap",
    start: new Date(best.from).toISOString(),
    end: new Date(best.to).toISOString(),
    afterGame: iso(best.afterGame),
    beforeGame: iso(best.beforeGame),
  };
}

/** Text for the Food Menu card, e.g. "12:20 PM to 1:00 PM" / "Between your 12:00 PM and 1:00 PM games". */
export function describeLunch(s: LunchSuggestion, fmt: (iso: string) => string): { headline: string; detail: string } {
  if (s.kind === "none") {
    return {
      headline: "Grab food when you can",
      detail: "Your games don't leave a 30 minute break during lunch. Eat in your longest break or right after your last game.",
    };
  }
  const detail =
    s.afterGame && s.beforeGame
      ? `Between your ${fmt(s.afterGame)} and ${fmt(s.beforeGame)} games`
      : s.afterGame
        ? `After your ${fmt(s.afterGame)} game`
        : s.beforeGame
          ? `Before your ${fmt(s.beforeGame)} game`
          : "You have no games during lunch";
  return { headline: `${fmt(s.start)} to ${fmt(s.end)}`, detail };
}

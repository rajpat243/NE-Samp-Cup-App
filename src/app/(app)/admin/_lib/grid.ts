export type GridGame = {
  id: string;
  court_id: number | null;
  slot_start: string | null;
  status: string;
  phase: "regular" | "playoff";
  home: string;
  away: string;
  home_score: number;
  away_score: number;
};

export type GridCourt = { id: number; name: string };

export type Grid = {
  /** ISO start times, one column each. */
  slots: string[];
  rows: { court: GridCourt; cells: (GridGame | null)[] }[];
  /** Games with no court or time, or on a court that no longer exists. */
  unplaced: GridGame[];
  /** A second game on the same court and slot. */
  clashes: GridGame[];
};

export type Tone = "upcoming" | "live" | "final";

export function toneOf(status: string): Tone {
  if (status === "scheduled") return "upcoming";
  if (status === "final") return "final";
  return "live";
}

/**
 * Courts down the side, time slots across the top. Columns run every
 * `slotMinutes` from the first game to the last, so gaps in the day show up as
 * empty columns; off grid start times get a column of their own.
 */
export function buildGrid(courts: GridCourt[], games: GridGame[], slotMinutes = 20): Grid {
  const courtIds = new Set(courts.map((c) => c.id));
  const placed = games.filter((g) => g.slot_start && g.court_id != null && courtIds.has(g.court_id));
  const unplaced = games.filter((g) => !placed.includes(g));

  const times = new Set<number>();
  const ms = placed.map((g) => new Date(g.slot_start!).getTime());
  if (ms.length) {
    const first = Math.min(...ms);
    const last = Math.max(...ms);
    for (let t = first; t <= last; t += slotMinutes * 60_000) times.add(t);
    ms.forEach((t) => times.add(t));
  }
  const slotMs = [...times].sort((a, b) => a - b);
  const col = new Map(slotMs.map((t, i) => [t, i]));

  const clashes: GridGame[] = [];
  const rows = [...courts]
    .sort((a, b) => a.id - b.id)
    .map((court) => {
      const cells: (GridGame | null)[] = slotMs.map(() => null);
      for (const g of placed.filter((x) => x.court_id === court.id)) {
        const i = col.get(new Date(g.slot_start!).getTime())!;
        if (cells[i]) clashes.push(g);
        else cells[i] = g;
      }
      return { court, cells };
    });

  return { slots: slotMs.map((t) => new Date(t).toISOString()), rows, unplaced, clashes };
}

export function anyLive(games: Pick<GridGame, "status">[]): boolean {
  return games.some((g) => toneOf(g.status) === "live");
}

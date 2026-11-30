export type FinalGame = {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
};

export type StandingRow = {
  teamId: string;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  /** Point differential with each game clamped to ±20. */
  cappedDiff: number;
  wp: number;
  owp: number;
  oowp: number;
  rpi: number;
  rank: number;
  /** True when wins, capped diff and RPI are all identical to a neighbour. */
  unresolvedTie: boolean;
};

export const DIFF_CAP = 20;

type Result = { opponent: string; won: boolean };

function winPct(results: Result[]): number {
  if (!results.length) return 0;
  return results.filter((r) => r.won).length / results.length;
}

/**
 * Regular season standings.
 * Order: 1) wins 2) point differential capped at 20 per game 3) RPI
 * RPI = 0.25 * WP + 0.50 * OWP + 0.25 * OOWP, where OWP ignores the
 * opponents' games against the team being rated (standard RPI).
 */
export function computeStandings(teamIds: string[], games: FinalGame[]): StandingRow[] {
  const results = new Map<string, Result[]>(teamIds.map((t) => [t, []]));
  const pf = new Map<string, number>(teamIds.map((t) => [t, 0]));
  const pa = new Map<string, number>(teamIds.map((t) => [t, 0]));
  const capped = new Map<string, number>(teamIds.map((t) => [t, 0]));

  for (const g of games) {
    if (g.homeScore === g.awayScore) continue; // overtime means a final is never tied
    const diff = Math.max(-DIFF_CAP, Math.min(DIFF_CAP, g.homeScore - g.awayScore));
    const homeWon = g.homeScore > g.awayScore;
    results.get(g.homeTeamId)?.push({ opponent: g.awayTeamId, won: homeWon });
    results.get(g.awayTeamId)?.push({ opponent: g.homeTeamId, won: !homeWon });
    pf.set(g.homeTeamId, (pf.get(g.homeTeamId) ?? 0) + g.homeScore);
    pa.set(g.homeTeamId, (pa.get(g.homeTeamId) ?? 0) + g.awayScore);
    pf.set(g.awayTeamId, (pf.get(g.awayTeamId) ?? 0) + g.awayScore);
    pa.set(g.awayTeamId, (pa.get(g.awayTeamId) ?? 0) + g.homeScore);
    capped.set(g.homeTeamId, (capped.get(g.homeTeamId) ?? 0) + diff);
    capped.set(g.awayTeamId, (capped.get(g.awayTeamId) ?? 0) - diff);
  }

  const wp = new Map(teamIds.map((t) => [t, winPct(results.get(t) ?? [])]));

  // Opponent's win pct excluding games against `excluding`
  const wpExcluding = (team: string, excluding: string) =>
    winPct((results.get(team) ?? []).filter((r) => r.opponent !== excluding));

  const owp = new Map(
    teamIds.map((t) => {
      const opps = (results.get(t) ?? []).map((r) => r.opponent);
      const v = opps.length ? opps.reduce((s, o) => s + wpExcluding(o, t), 0) / opps.length : 0;
      return [t, v];
    }),
  );

  const oowp = new Map(
    teamIds.map((t) => {
      const opps = (results.get(t) ?? []).map((r) => r.opponent);
      const v = opps.length ? opps.reduce((s, o) => s + (owp.get(o) ?? 0), 0) / opps.length : 0;
      return [t, v];
    }),
  );

  const rows: StandingRow[] = teamIds.map((t) => {
    const r = results.get(t) ?? [];
    const w = r.filter((x) => x.won).length;
    const rpi = 0.25 * (wp.get(t) ?? 0) + 0.5 * (owp.get(t) ?? 0) + 0.25 * (oowp.get(t) ?? 0);
    return {
      teamId: t,
      wins: w,
      losses: r.length - w,
      pointsFor: pf.get(t) ?? 0,
      pointsAgainst: pa.get(t) ?? 0,
      cappedDiff: capped.get(t) ?? 0,
      wp: wp.get(t) ?? 0,
      owp: owp.get(t) ?? 0,
      oowp: oowp.get(t) ?? 0,
      rpi,
      rank: 0,
      unresolvedTie: false,
    };
  });

  const EPS = 1e-9;
  const cmp = (a: StandingRow, b: StandingRow) =>
    b.wins - a.wins ||
    b.cappedDiff - a.cappedDiff ||
    (Math.abs(b.rpi - a.rpi) > EPS ? b.rpi - a.rpi : 0);

  rows.sort((a, b) => cmp(a, b) || a.teamId.localeCompare(b.teamId));
  rows.forEach((row, i) => {
    row.rank = i + 1;
    const prev = rows[i - 1];
    const next = rows[i + 1];
    row.unresolvedTie = (!!prev && cmp(prev, row) === 0) || (!!next && cmp(row, next) === 0);
  });
  return rows;
}

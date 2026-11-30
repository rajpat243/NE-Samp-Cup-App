import {
  createBracket,
  propagate,
  recordWinner,
  seedOrder,
  type Bracket,
  type BracketMatch,
} from "../../../../lib/tournament/playoffs";

/**
 * The playoff bracket lives in the games table: one row per match in every
 * round (phase = 'playoff', bracket_round / bracket_index). Top slot = home,
 * bottom slot = away. A first round bye is a row with one team, already final.
 * Later round rows start with no teams and are filled as winners come in.
 */
export type PlayoffRow = {
  bracket_round: number;
  bracket_index: number;
  home_team_id: string | null;
  away_team_id: string | null;
  status: string;
  home_score: number;
  away_score: number;
};

export function isBye(r: Pick<PlayoffRow, "bracket_round" | "home_team_id" | "away_team_id">): boolean {
  return r.bracket_round === 1 && (r.home_team_id == null) !== (r.away_team_id == null);
}

export function rowWinner(r: PlayoffRow): string | null {
  if (isBye(r)) return r.home_team_id ?? r.away_team_id;
  if (r.status !== "final" || r.home_score === r.away_score) return null;
  return r.home_score > r.away_score ? r.home_team_id : r.away_team_id;
}

const toRow = (m: BracketMatch): PlayoffRow => {
  const bye = m.round === 1 && (!m.top || !m.bottom);
  return {
    bracket_round: m.round,
    bracket_index: m.index,
    home_team_id: m.top?.teamId ?? null,
    away_team_id: m.bottom?.teamId ?? null,
    status: bye ? "final" : "scheduled",
    home_score: 0,
    away_score: 0,
  };
};

/** Rows for a fresh bracket from teams ranked best first (top `maxTeams` qualify). */
export function planBracket(rankedTeamIds: string[], maxTeams = 16): PlayoffRow[] {
  return createBracket(rankedTeamIds, maxTeams).rounds.flat().map(toRow);
}

export type BracketSync = {
  /** Later round rows whose teams should change to match results so far. */
  updates: { bracket_round: number; bracket_index: number; home_team_id: string | null; away_team_id: string | null }[];
  /** Rows that disagree with the results but have already started, so they're left alone. */
  conflicts: string[];
  champion: string | null;
  rounds: number;
};

/**
 * Replays stored results through the bracket logic and reports which later
 * round rows need their teams filled in (or changed, if an earlier result was
 * corrected). Never touches a row that has started.
 */
export function syncBracket(rows: PlayoffRow[]): BracketSync {
  const first = rows.filter((r) => r.bracket_round === 1).sort((a, b) => a.bracket_index - b.bracket_index);
  if (!first.length) return { updates: [], conflicts: [], champion: null, rounds: 0 };
  const size = first.length * 2;
  const totalRounds = Math.log2(size);
  if (!Number.isInteger(totalRounds)) throw new Error("The stored bracket is not a power of two.");
  const order = seedOrder(size);
  const at = (round: number, index: number) =>
    rows.find((r) => r.bracket_round === round && r.bracket_index === index);

  let bracket: Bracket = {
    size,
    rounds: Array.from({ length: totalRounds }, (_, ri) =>
      Array.from({ length: size / 2 ** (ri + 1) }, (_, i): BracketMatch => {
        if (ri > 0) return { round: ri + 1, index: i, top: null, bottom: null, winnerTeamId: null };
        const r = first[i];
        const top = r.home_team_id ? { seed: order[2 * i], teamId: r.home_team_id } : null;
        const bottom = r.away_team_id ? { seed: order[2 * i + 1], teamId: r.away_team_id } : null;
        return { round: 1, index: i, top, bottom, winnerTeamId: rowWinner(r) };
      }),
    ),
  };
  bracket = propagate(bracket);

  const conflicts: string[] = [];
  const same = (m: BracketMatch, r: PlayoffRow) =>
    (m.top?.teamId ?? null) === r.home_team_id && (m.bottom?.teamId ?? null) === r.away_team_id;

  for (let round = 2; round <= totalRounds; round++) {
    for (const m of bracket.rounds[round - 1]) {
      const r = at(round, m.index);
      if (!r) continue;
      const w = rowWinner(r);
      if (w && same(m, r) && m.top && m.bottom) bracket = recordWinner(bracket, round, m.index, w);
    }
  }

  const updates: BracketSync["updates"] = [];
  for (let round = 2; round <= totalRounds; round++) {
    for (const m of bracket.rounds[round - 1]) {
      const r = at(round, m.index);
      if (!r || same(m, r)) continue;
      if (r.status === "scheduled") {
        updates.push({
          bracket_round: round,
          bracket_index: m.index,
          home_team_id: m.top?.teamId ?? null,
          away_team_id: m.bottom?.teamId ?? null,
        });
      } else {
        conflicts.push(`Round ${round} game ${m.index + 1} has started but an earlier result changed. Reset or fix it by hand.`);
      }
    }
  }

  return { updates, conflicts, champion: bracket.rounds[totalRounds - 1][0].winnerTeamId, rounds: totalRounds };
}

export function roundName(round: number, totalRounds: number): string {
  const fromEnd = totalRounds - round;
  if (fromEnd === 0) return "Final";
  if (fromEnd === 1) return "Semifinals";
  if (fromEnd === 2) return "Quarterfinals";
  return `Round ${round}`;
}

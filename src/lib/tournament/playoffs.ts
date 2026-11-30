export type BracketSlot = { seed: number; teamId: string } | null;

export type BracketMatch = {
  round: number; // 1 based
  index: number; // position within the round, top to bottom
  top: BracketSlot;
  bottom: BracketSlot;
  winnerTeamId: string | null;
};

export type Bracket = { size: number; rounds: BracketMatch[][] };

/**
 * Standard seeding order so 1 and 2 can only meet in the final:
 * size 4 -> [1,4,2,3], size 8 -> [1,8,4,5,2,7,3,6], ...
 */
export function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/**
 * Seeds the top `maxTeams` teams (already ranked best first). If fewer teams
 * qualify than the bracket size, the missing low seeds become byes and the
 * higher seed advances automatically.
 */
export function createBracket(rankedTeamIds: string[], maxTeams = 16): Bracket {
  const teams = rankedTeamIds.slice(0, maxTeams);
  if (teams.length < 2) throw new Error("At least two teams are needed for a bracket.");
  const size = nextPow2(teams.length);
  const order = seedOrder(size);
  const slot = (seed: number): BracketSlot =>
    seed <= teams.length ? { seed, teamId: teams[seed - 1] } : null;

  const totalRounds = Math.log2(size);
  const rounds: BracketMatch[][] = [];
  const first: BracketMatch[] = [];
  for (let i = 0; i < size / 2; i++) {
    const top = slot(order[2 * i]);
    const bottom = slot(order[2 * i + 1]);
    const bye = !top || !bottom;
    first.push({
      round: 1,
      index: i,
      top,
      bottom,
      winnerTeamId: bye ? (top ?? bottom)?.teamId ?? null : null,
    });
  }
  rounds.push(first);
  for (let r = 2; r <= totalRounds; r++) {
    rounds.push(
      Array.from({ length: size / 2 ** r }, (_, i) => ({
        round: r,
        index: i,
        top: null,
        bottom: null,
        winnerTeamId: null,
      })),
    );
  }
  return propagate({ size, rounds });
}

/** Fills later rounds from decided winners. Pure: returns a new bracket. */
export function propagate(bracket: Bracket): Bracket {
  const rounds = bracket.rounds.map((r) => r.map((m) => ({ ...m })));
  for (let r = 1; r < rounds.length; r++) {
    for (const m of rounds[r]) {
      const feedTop = rounds[r - 1][m.index * 2];
      const feedBottom = rounds[r - 1][m.index * 2 + 1];
      const seedOf = (feed: BracketMatch) =>
        [feed.top, feed.bottom].find((s) => s?.teamId === feed.winnerTeamId) ?? null;
      const top = feedTop.winnerTeamId ? seedOf(feedTop) : null;
      const bottom = feedBottom.winnerTeamId ? seedOf(feedBottom) : null;
      if (m.top?.teamId !== top?.teamId || m.bottom?.teamId !== bottom?.teamId) {
        m.winnerTeamId = null; // an earlier result changed, so this one is void
      }
      m.top = top;
      m.bottom = bottom;
    }
  }
  return { size: bracket.size, rounds };
}

export function recordWinner(bracket: Bracket, round: number, index: number, winnerTeamId: string): Bracket {
  const m = bracket.rounds[round - 1]?.[index];
  if (!m) throw new Error("No such match.");
  if (m.top?.teamId !== winnerTeamId && m.bottom?.teamId !== winnerTeamId) {
    throw new Error("Winner must be one of the two teams in the match.");
  }
  const copy: Bracket = {
    size: bracket.size,
    rounds: bracket.rounds.map((r) => r.map((x) => ({ ...x }))),
  };
  copy.rounds[round - 1][index].winnerTeamId = winnerTeamId;
  return propagate(copy);
}

export function champion(bracket: Bracket): string | null {
  return bracket.rounds[bracket.rounds.length - 1][0].winnerTeamId;
}

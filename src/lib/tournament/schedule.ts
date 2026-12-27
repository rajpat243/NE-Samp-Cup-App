export type ScheduledGame = {
  round: number; // 1 based
  slot: number; // 0 based time slot index
  court: number; // 0 based court index
  startsAt: Date;
  homeTeamId: string;
  awayTeamId: string;
};

export type ScheduleOptions = {
  teamIds: string[];
  courts: number;
  startsAt: Date;
  slotMinutes?: number;
  gamesPerTeam?: number;
  /** Minimum empty slots between a team's games. Defaults to 1 (no back to back). 0 allows back to back. */
  minRestSlots?: number;
  /** Injected for tests; defaults to Math.random. */
  random?: () => number;
};

export type ScheduleResult = {
  games: ScheduledGame[];
  slotsUsed: number;
  endsAt: Date;
};

export class ScheduleError extends Error {}

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Circle method: with n (even) teams this yields n - 1 rounds where every team
 * plays exactly once per round and no pairing repeats. We keep the first
 * `rounds` of them, after shuffling the teams so the opponents are random.
 */
export function roundRobinRounds(teamIds: string[], rounds: number): [string, string][][] {
  const n = teamIds.length;
  if (n % 2 !== 0) throw new ScheduleError("An even number of teams is required.");
  if (rounds > n - 1) {
    throw new ScheduleError(`${n} teams can play at most ${n - 1} different opponents.`);
  }
  const fixed = teamIds[0];
  let rotating = teamIds.slice(1);
  const result: [string, string][][] = [];
  for (let r = 0; r < rounds; r++) {
    const lineup = [fixed, ...rotating];
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = lineup[i];
      const b = lineup[n - 1 - i];
      // alternate home/away so the fixed team isn't always home
      pairs.push((r + i) % 2 === 0 ? [a, b] : [b, a]);
    }
    result.push(pairs);
    rotating = [rotating[rotating.length - 1], ...rotating.slice(0, -1)];
  }
  return result;
}

/**
 * Builds the regular season: each team plays `gamesPerTeam` different random
 * opponents. Games are packed into the earliest slot where the court is free
 * and neither team is already playing (or resting).
 */
export function generateRegularSeason(opts: ScheduleOptions): ScheduleResult {
  const {
    teamIds,
    courts,
    startsAt,
    slotMinutes = 20,
    gamesPerTeam = 4,
    minRestSlots = 1,
    random = Math.random,
  } = opts;

  if (courts < 1) throw new ScheduleError("At least one court is required.");
  if (new Set(teamIds).size !== teamIds.length) throw new ScheduleError("Duplicate team ids.");

  const rounds = roundRobinRounds(shuffle(teamIds, random), gamesPerTeam);

  const courtBusy = new Map<number, Set<number>>(); // slot -> courts used
  const teamSlots = new Map<string, number[]>();
  const games: ScheduledGame[] = [];

  const teamFree = (team: string, slot: number) =>
    (teamSlots.get(team) ?? []).every((s) => Math.abs(s - slot) > minRestSlots);

  rounds.forEach((pairs, roundIndex) => {
    for (const [home, away] of shuffle(pairs, random)) {
      for (let slot = 0; ; slot++) {
        const used = courtBusy.get(slot) ?? new Set<number>();
        if (used.size >= courts || !teamFree(home, slot) || !teamFree(away, slot)) continue;
        let court = 0;
        while (used.has(court)) court++;
        used.add(court);
        courtBusy.set(slot, used);
        teamSlots.set(home, [...(teamSlots.get(home) ?? []), slot]);
        teamSlots.set(away, [...(teamSlots.get(away) ?? []), slot]);
        games.push({
          round: roundIndex + 1,
          slot,
          court,
          startsAt: new Date(startsAt.getTime() + slot * slotMinutes * 60_000),
          homeTeamId: home,
          awayTeamId: away,
        });
        break;
      }
    }
  });

  games.sort((a, b) => a.slot - b.slot || a.court - b.court);
  const slotsUsed = games.length ? Math.max(...games.map((g) => g.slot)) + 1 : 0;
  return {
    games,
    slotsUsed,
    endsAt: new Date(startsAt.getTime() + slotsUsed * slotMinutes * 60_000),
  };
}

/** Team ids that play in two neighbouring slots at least once. */
export function backToBackTeams(games: Pick<ScheduledGame, "slot" | "homeTeamId" | "awayTeamId">[]): string[] {
  const slots = new Map<string, number[]>();
  for (const g of games) for (const t of [g.homeTeamId, g.awayTeamId]) slots.set(t, [...(slots.get(t) ?? []), g.slot]);
  const out: string[] = [];
  for (const [t, s] of slots) {
    s.sort((a, b) => a - b);
    if (s.some((v, i) => i > 0 && v - s[i - 1] <= 1)) out.push(t);
  }
  return out;
}

export type ScheduleConflict = { kind: "court" | "team" | "repeat"; message: string };

/** Independent check used by tests and by the admin "validate schedule" button. */
export function findConflicts(
  games: Pick<ScheduledGame, "slot" | "court" | "homeTeamId" | "awayTeamId">[],
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const courtKeys = new Set<string>();
  const teamKeys = new Set<string>();
  const pairKeys = new Set<string>();
  for (const g of games) {
    const ck = `${g.slot}:${g.court}`;
    if (courtKeys.has(ck)) conflicts.push({ kind: "court", message: `Court ${g.court + 1} double booked in slot ${g.slot + 1}` });
    courtKeys.add(ck);
    for (const t of [g.homeTeamId, g.awayTeamId]) {
      const tk = `${g.slot}:${t}`;
      if (teamKeys.has(tk)) conflicts.push({ kind: "team", message: `Team ${t} has two games in slot ${g.slot + 1}` });
      teamKeys.add(tk);
    }
    const pk = [g.homeTeamId, g.awayTeamId].sort().join("|");
    if (pairKeys.has(pk)) conflicts.push({ kind: "repeat", message: `${pk.replace("|", " vs ")} meet twice` });
    pairKeys.add(pk);
  }
  return conflicts;
}

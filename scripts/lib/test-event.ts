/**
 * Pure builders for the fake test event (no network). Everything is seeded so
 * the same run always produces the same people, teams and box scores.
 */

export const TEST_PLAYER_FIRST_ID = 770001;
export const TEST_OFFICIAL_FIRST_ID = 780001;
export const TEST_PLAYER_COUNT = 120;
export const TEST_OFFICIAL_COUNT = 24;
export const TEST_TEAM_SIZE = 4;
export const TEST_COURTS = 6;
export const TEST_ANNOUNCEMENT_TITLE = "Test event";

/** Teams per center; adds up to 30 teams of 4 = 120 players. */
export const CENTER_TEAMS: [string, number][] = [
  ["Hartford", 5],
  ["Boston", 5],
  ["Worcester", 4],
  ["Providence", 4],
  ["Lowell", 3],
  ["Stamford", 3],
  ["New Haven", 3],
  ["Springfield", 3],
];

const FIRST = [
  "Aarav", "Arjun", "Dhruv", "Harsh", "Jay", "Kunal", "Meet", "Neel", "Om", "Parth",
  "Rishi", "Sahil", "Tirth", "Utsav", "Vivek", "Yash", "Krish", "Dev", "Nirav", "Hetan",
  "Akshar", "Shlok", "Jinay", "Darsh", "Pranav", "Smit", "Mihir", "Ved", "Kavan", "Tanay",
];
const LAST = [
  "Patel", "Shah", "Desai", "Mehta", "Joshi", "Amin", "Bhatt", "Modi", "Trivedi", "Vyas",
  "Dave", "Parikh", "Thakkar", "Pandya", "Raval",
];

/** mulberry32: small, fast, deterministic. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type FakePerson = {
  bkmsId: string;
  firstName: string;
  lastName: string;
  center: string;
  role: "player" | "referee" | "scorekeeper";
};
export type FakeTeam = { name: string; center: string; bkmsIds: string[] };

/** 120 players grouped into 30 teams of 4, each team from one center. */
export function buildPlayersAndTeams(seed = 2027): { players: FakePerson[]; teams: FakeTeam[] } {
  const r = rng(seed);
  const players: FakePerson[] = [];
  const teams: FakeTeam[] = [];
  const usedNames = new Set<string>();
  let id = TEST_PLAYER_FIRST_ID;
  for (const [center, count] of CENTER_TEAMS) {
    for (let n = 1; n <= count; n++) {
      const team: FakeTeam = { name: `${center} ${n}`, center, bkmsIds: [] };
      for (let k = 0; k < TEST_TEAM_SIZE; k++) {
        let first = "";
        let last = "";
        // keep full names unique so lists and box scores are easy to read
        for (let tries = 0; tries < 50; tries++) {
          first = FIRST[Math.floor(r() * FIRST.length)];
          last = LAST[Math.floor(r() * LAST.length)];
          if (!usedNames.has(`${first} ${last}`)) break;
        }
        usedNames.add(`${first} ${last}`);
        const bkmsId = String(id++);
        players.push({ bkmsId, firstName: first, lastName: last, center, role: "player" });
        team.bkmsIds.push(bkmsId);
      }
      teams.push(team);
    }
  }
  return { players, teams };
}

/** 12 referees then 12 scorekeepers, spread over the centers. */
export function buildOfficials(seed = 2028): FakePerson[] {
  const r = rng(seed);
  const centers = CENTER_TEAMS.map(([c]) => c);
  return Array.from({ length: TEST_OFFICIAL_COUNT }, (_, i) => ({
    bkmsId: String(TEST_OFFICIAL_FIRST_ID + i),
    firstName: FIRST[Math.floor(r() * FIRST.length)],
    lastName: LAST[Math.floor(r() * LAST.length)],
    center: centers[i % centers.length],
    role: i < TEST_OFFICIAL_COUNT / 2 ? ("referee" as const) : ("scorekeeper" as const),
  }));
}

export type SimEvent = { side: "home" | "away"; player: number; kind: "pts" | "reb" | "stl" | "blk" | "pf"; value: number; period: number };

/**
 * A plausible box score for a game between two teams of `size` players.
 * `periods` lists which halves have been played (e.g. [1] for a game in the
 * first half). Final games (`final: true`) never end tied.
 */
export function simulateGame(
  r: () => number,
  opts: { homeSize: number; awaySize: number; periods: number[]; final: boolean; progress?: number },
): SimEvent[] {
  const events: SimEvent[] = [];
  const progress = opts.progress ?? 1;
  const target = () => Math.round((14 + r() * 21) * progress); // 14-35 for a full game
  const score = (side: "home" | "away", size: number, goal: number) => {
    let total = 0;
    while (total < goal) {
      const roll = r();
      const value = roll < 0.18 ? 1 : roll < 0.8 ? 2 : 3;
      const player = Math.floor(r() * size);
      const period = opts.periods[Math.floor(r() * opts.periods.length)];
      events.push({ side, player, kind: "pts", value, period });
      total += value;
    }
    return total;
  };
  let home = score("home", opts.homeSize, target());
  const away = score("away", opts.awaySize, target());
  if (opts.final && home === away) {
    events.push({ side: "home", player: 0, kind: "pts", value: 2, period: opts.periods[opts.periods.length - 1] });
    home += 2;
  }
  for (const [side, size] of [["home", opts.homeSize], ["away", opts.awaySize]] as const) {
    const extra = (kind: SimEvent["kind"], lo: number, hi: number) => {
      const n = Math.round((lo + r() * (hi - lo)) * progress);
      for (let i = 0; i < n; i++) {
        events.push({ side, player: Math.floor(r() * size), kind, value: 1, period: opts.periods[Math.floor(r() * opts.periods.length)] });
      }
    };
    extra("reb", 6, 14);
    extra("stl", 1, 5);
    extra("blk", 0, 3);
    extra("pf", 2, 7);
  }
  // nobody fouls out in the sample data: cap personal fouls at 4 per player
  const fouls = new Map<string, number>();
  return events.filter((e) => {
    if (e.kind !== "pf") return true;
    const key = `${e.side}:${e.player}`;
    const n = (fouls.get(key) ?? 0) + 1;
    fouls.set(key, n);
    return n <= 4;
  });
}

export function totals(events: SimEvent[]) {
  const sum = (side: "home" | "away") =>
    events.filter((e) => e.side === side && e.kind === "pts").reduce((s, e) => s + e.value, 0);
  return { home: sum("home"), away: sum("away") };
}

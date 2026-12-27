import { describe, expect, it } from "vitest";
import { greeting, initials } from "./greeting";
import { backToBackTeams, findConflicts, generateRegularSeason, roundRobinRounds, ScheduleError } from "./schedule";
import { computeStandings, type FinalGame } from "./standings";
import { champion, createBracket, recordWinner, seedOrder } from "./playoffs";
import {
  clockRemaining,
  foulPenalty,
  formatClock,
  isStopClockTime,
  nextPhase,
  playerStatus,
  timeoutsAvailable,
} from "./clock";

// deterministic RNG (mulberry32)
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const teams = (n: number) => Array.from({ length: n }, (_, i) => `T${i + 1}`);

describe("greeting", () => {
  it("adds bhai to the first name", () => {
    expect(greeting({ firstName: "Dhruv", lastName: "Patel" })).toBe("Jai Swaminarayan Dhruvbhai");
  });
  it("addresses swamis by name and Swami", () => {
    expect(greeting({ firstName: "Aksharmanan", lastName: "Swami" })).toBe("Jai Swaminarayan Aksharmanan Swami");
  });
  it("makes initials", () => {
    expect(initials({ firstName: "raj", lastName: "patel" })).toBe("RP");
  });
});

describe("schedule", () => {
  it("rejects odd team counts", () => {
    expect(() => roundRobinRounds(teams(7), 4)).toThrow(ScheduleError);
  });
  it("rejects too few teams for 4 different opponents", () => {
    expect(() => roundRobinRounds(teams(4), 4)).toThrow(ScheduleError);
  });

  for (const n of [6, 10, 32, 64]) {
    it(`${n} teams: 4 games each, no repeats, no overlaps on 6 courts`, () => {
      const start = new Date("2027-01-18T13:00:00Z");
      const { games, slotsUsed, endsAt } = generateRegularSeason({
        teamIds: teams(n),
        courts: 6,
        startsAt: start,
        random: rng(n),
      });
      expect(games).toHaveLength(2 * n);
      for (const t of teams(n)) {
        expect(games.filter((g) => g.homeTeamId === t || g.awayTeamId === t)).toHaveLength(4);
      }
      expect(findConflicts(games)).toEqual([]);
      expect(Math.max(...games.map((g) => g.court))).toBeLessThan(6);
      expect(endsAt.getTime() - start.getTime()).toBe(slotsUsed * 20 * 60_000);
    });
  }

  it("64 teams fits in the minimum number of slots", () => {
    const { slotsUsed } = generateRegularSeason({
      teamIds: teams(64),
      courts: 6,
      startsAt: new Date(),
      random: rng(1),
    });
    expect(slotsUsed).toBe(Math.ceil(128 / 6)); // 22 slots = 7h20m
  });

  it("respects a rest gap when asked", () => {
    const { games } = generateRegularSeason({
      teamIds: teams(12),
      courts: 6,
      startsAt: new Date(),
      minRestSlots: 1,
      random: rng(3),
    });
    for (const t of teams(12)) {
      const slots = games.filter((g) => g.homeTeamId === t || g.awayTeamId === t).map((g) => g.slot).sort((a, b) => a - b);
      for (let i = 1; i < slots.length; i++) expect(slots[i] - slots[i - 1]).toBeGreaterThan(1);
    }
  });

  it("never schedules back to back by default (30 teams, 6 courts)", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { games, slotsUsed } = generateRegularSeason({ teamIds: teams(30), courts: 6, startsAt: new Date(), random: rng(seed) });
      expect(backToBackTeams(games)).toEqual([]);
      expect(slotsUsed).toBeLessThanOrEqual(11);
    }
  });

  it("flags back to back teams", () => {
    const g = [
      { slot: 0, homeTeamId: "A", awayTeamId: "B" },
      { slot: 1, homeTeamId: "A", awayTeamId: "C" },
      { slot: 3, homeTeamId: "B", awayTeamId: "C" },
    ];
    expect(backToBackTeams(g).sort()).toEqual(["A"]);
    const loose = generateRegularSeason({ teamIds: teams(30), courts: 6, startsAt: new Date(), minRestSlots: 0, random: rng(7) });
    expect(backToBackTeams(loose.games).length).toBeGreaterThan(0);
  });

  it("finds conflicts in a bad schedule", () => {
    const bad = [
      { slot: 0, court: 0, homeTeamId: "A", awayTeamId: "B" },
      { slot: 0, court: 0, homeTeamId: "C", awayTeamId: "A" },
      { slot: 1, court: 0, homeTeamId: "B", awayTeamId: "A" },
    ];
    const kinds = findConflicts(bad).map((c) => c.kind).sort();
    expect(kinds).toEqual(["court", "repeat", "team"]);
  });
});

describe("standings", () => {
  const g = (h: string, a: string, hs: number, as: number): FinalGame => ({
    homeTeamId: h,
    awayTeamId: a,
    homeScore: hs,
    awayScore: as,
  });

  it("ranks by wins first", () => {
    const rows = computeStandings(["A", "B", "C"], [g("A", "B", 20, 10), g("A", "C", 20, 10), g("B", "C", 15, 14)]);
    expect(rows.map((r) => r.teamId)).toEqual(["A", "B", "C"]);
    expect(rows[0]).toMatchObject({ wins: 2, losses: 0 });
  });

  it("caps point differential at 20 per game", () => {
    const rows = computeStandings(["A", "B", "C", "D"], [g("A", "B", 50, 10), g("C", "D", 30, 5)]);
    const a = rows.find((r) => r.teamId === "A")!;
    const c = rows.find((r) => r.teamId === "C")!;
    expect(a.cappedDiff).toBe(20);
    expect(c.cappedDiff).toBe(20);
    expect(a.pointsFor - a.pointsAgainst).toBe(40);
  });

  it("uses capped diff before RPI on equal records", () => {
    const rows = computeStandings(["A", "B", "C", "D"], [g("A", "C", 30, 20), g("B", "D", 30, 15)]);
    expect(rows[0].teamId).toBe("B");
    expect(rows[1].teamId).toBe("A");
  });

  it("falls back to RPI when wins and capped diff tie", () => {
    // A and B both 1-0, both +10. A beat E (who went 2-1); B beat F (who went 0-1).
    const games = [g("A", "E", 20, 10), g("B", "F", 20, 10), g("E", "X", 20, 10), g("E", "Y", 20, 10)];
    const rows = computeStandings(["A", "B", "E", "F", "X", "Y"], games);
    const a = rows.find((r) => r.teamId === "A")!;
    const b = rows.find((r) => r.teamId === "B")!;
    expect(a.owp).toBe(1); // E is 2-0 when the game vs A is removed
    expect(b.owp).toBe(0);
    expect(a.rank).toBeLessThan(b.rank);
    expect(a.rpi).toBeCloseTo(0.25 * 1 + 0.5 * 1 + 0.25 * a.oowp);
  });

  it("flags a tie it can't break", () => {
    const rows = computeStandings(["A", "B", "C", "D"], [g("A", "C", 20, 10), g("B", "D", 20, 10)]);
    expect(rows.find((r) => r.teamId === "A")!.unresolvedTie).toBe(true);
  });
});

describe("playoffs", () => {
  it("seeds 1 v 16, 8 v 9 ... so 1 and 2 meet only in the final", () => {
    expect(seedOrder(16)).toEqual([1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11]);
  });

  it("builds a 16 team bracket from the top 16 and crowns a champion", () => {
    const ranked = teams(20);
    let b = createBracket(ranked);
    expect(b.rounds.map((r) => r.length)).toEqual([8, 4, 2, 1]);
    expect(b.rounds[0][0].top?.teamId).toBe("T1");
    expect(b.rounds[0][0].bottom?.teamId).toBe("T16");
    // higher seed wins every game
    for (let r = 1; r <= 4; r++) {
      b.rounds[r - 1].forEach((m, i) => {
        const w = [m.top!, m.bottom!].sort((x, y) => x.seed - y.seed)[0];
        b = recordWinner(b, r, i, w.teamId);
      });
    }
    expect(champion(b)).toBe("T1");
  });

  it("gives byes to the top seeds when fewer than 16 qualify", () => {
    const b = createBracket(teams(12));
    expect(b.size).toBe(16);
    const byes = b.rounds[0].filter((m) => !m.top || !m.bottom);
    expect(byes).toHaveLength(4);
    expect(byes.map((m) => m.winnerTeamId).sort()).toEqual(["T1", "T2", "T3", "T4"]);
    expect(b.rounds[1][0].top?.teamId).toBe("T1");
  });

  it("clears later results when an earlier one changes", () => {
    let b = createBracket(teams(4));
    b = recordWinner(b, 1, 0, "T1");
    b = recordWinner(b, 1, 1, "T2");
    b = recordWinner(b, 2, 0, "T1");
    expect(champion(b)).toBe("T1");
    b = recordWinner(b, 1, 0, "T4");
    expect(champion(b)).toBeNull();
    expect(b.rounds[1][0].top?.teamId).toBe("T4");
  });

  it("rejects a winner who isn't in the match", () => {
    const b = createBracket(teams(4));
    expect(() => recordWinner(b, 1, 0, "T2")).toThrow();
  });
});

describe("clock and rules", () => {
  it("counts down from the server anchor", () => {
    const state = { running: true, anchorMs: 1_000_000, remainingMs: 420_000 };
    expect(clockRemaining(state, 1_000_000 + 60_000)).toBe(360_000);
    expect(clockRemaining(state, 1_000_000 + 10 * 60_000)).toBe(0);
    expect(clockRemaining({ ...state, running: false }, 9e15)).toBe(420_000);
  });

  it("formats the clock", () => {
    expect(formatClock(420_000)).toBe("7:00");
    expect(formatClock(61_500)).toBe("1:02");
    expect(formatClock(0)).toBe("0:00");
  });

  it("enters stop clock mode in the final two minutes of play only", () => {
    expect(isStopClockTime("half1", 120_000)).toBe(true);
    expect(isStopClockTime("half1", 121_000)).toBe(false);
    expect(isStopClockTime("halftime", 60_000)).toBe(false);
    expect(isStopClockTime("overtime", 90_000)).toBe(true);
  });

  it("goes to overtime on a tie, repeatedly", () => {
    expect(nextPhase("half2", 20, 20)).toBe("overtime");
    expect(nextPhase("overtime", 24, 24)).toBe("overtime");
    expect(nextPhase("overtime", 26, 24)).toBe("review");
    expect(nextPhase("half2", 30, 20)).toBe("review");
  });

  it("allows one timeout per period", () => {
    expect(timeoutsAvailable(0)).toBe(1);
    expect(timeoutsAvailable(1)).toBe(0);
  });

  it("applies bonus from the 6th team foul, and OT rules", () => {
    expect(foulPenalty("half1", 5, 300_000)).toBe("none");
    expect(foulPenalty("half1", 6, 300_000)).toBe("one_and_one");
    expect(foulPenalty("overtime", 0, 90_000)).toBe("one_and_one");
    expect(foulPenalty("overtime", 0, 30_000)).toBe("two_shots");
  });

  it("fouls out on 5 personals, ejects on 2 techs or any flagrant", () => {
    expect(playerStatus({ personal: 4, technical: 1, flagrant: 0 })).toBe("ok");
    expect(playerStatus({ personal: 5, technical: 0, flagrant: 0 })).toBe("fouled_out");
    expect(playerStatus({ personal: 0, technical: 2, flagrant: 0 })).toBe("ejected");
    expect(playerStatus({ personal: 0, technical: 0, flagrant: 1 })).toBe("ejected");
  });
});

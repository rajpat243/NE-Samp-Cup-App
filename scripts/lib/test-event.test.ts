import { describe, expect, it } from "vitest";
import {
  buildOfficials,
  buildPlayersAndTeams,
  rng,
  simulateGame,
  totals,
  TEST_PLAYER_COUNT,
} from "./test-event";

describe("buildPlayersAndTeams", () => {
  const { players, teams } = buildPlayersAndTeams();
  it("makes 120 players on 30 teams of 4", () => {
    expect(players).toHaveLength(TEST_PLAYER_COUNT);
    expect(teams).toHaveLength(30);
    expect(teams.every((t) => t.bkmsIds.length === 4)).toBe(true);
    expect(new Set(teams.flatMap((t) => t.bkmsIds)).size).toBe(120);
  });
  it("uses BKMS IDs 770001..770120 and unique team names", () => {
    expect(players[0].bkmsId).toBe("770001");
    expect(players[119].bkmsId).toBe("770120");
    expect(new Set(teams.map((t) => t.name)).size).toBe(30);
  });
  it("keeps each team to one center and full names unique", () => {
    const center = new Map(players.map((p) => [p.bkmsId, p.center]));
    for (const t of teams) expect(t.bkmsIds.every((id) => center.get(id) === t.center)).toBe(true);
    expect(new Set(players.map((p) => `${p.firstName} ${p.lastName}`)).size).toBe(120);
  });
  it("is the same every run", () => {
    expect(buildPlayersAndTeams().players[37]).toEqual(players[37]);
  });
});

describe("buildOfficials", () => {
  it("makes 12 referees and 12 scorekeepers from 780001", () => {
    const o = buildOfficials();
    expect(o).toHaveLength(24);
    expect(o.filter((x) => x.role === "referee")).toHaveLength(12);
    expect(o.filter((x) => x.role === "scorekeeper")).toHaveLength(12);
    expect(o[0].bkmsId).toBe("780001");
    expect(o[23].bkmsId).toBe("780024");
  });
});

describe("simulateGame", () => {
  it("produces finals between roughly 14 and 35 with no ties", () => {
    const r = rng(9);
    for (let i = 0; i < 200; i++) {
      const ev = simulateGame(r, { homeSize: 4, awaySize: 4, periods: [1, 2], final: true });
      const t = totals(ev);
      expect(t.home).not.toBe(t.away);
      expect(Math.min(t.home, t.away)).toBeGreaterThanOrEqual(14);
      expect(Math.max(t.home, t.away)).toBeLessThanOrEqual(40);
    }
  });
  it("only uses valid stat values, the given periods, and nobody fouls out", () => {
    const ev = simulateGame(rng(3), { homeSize: 4, awaySize: 3, periods: [1], final: false, progress: 0.5 });
    for (const e of ev) {
      expect(e.period).toBe(1);
      if (e.kind === "pts") expect([1, 2, 3]).toContain(e.value);
      else expect(e.value).toBe(1);
      expect(e.player).toBeLessThan(e.side === "home" ? 4 : 3);
    }
    const fouls = new Map<string, number>();
    ev.filter((e) => e.kind === "pf").forEach((e) => fouls.set(`${e.side}${e.player}`, (fouls.get(`${e.side}${e.player}`) ?? 0) + 1));
    expect(Math.max(0, ...fouls.values())).toBeLessThanOrEqual(4);
  });
});

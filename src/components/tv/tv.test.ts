import { describe, expect, it } from "vitest";
import { bonusSides, gameProgress, gridFor, isOnCourt, nextOnCourt, pickTiles, sortForBoard } from "./shape";

describe("tv board", () => {
  it("lays out the grid by number of live games", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 13].map((n) => gridFor(n))).toEqual([
      { cols: 1, rows: 1 },
      { cols: 1, rows: 1 },
      { cols: 2, rows: 1 },
      { cols: 2, rows: 2 },
      { cols: 2, rows: 2 },
      { cols: 3, rows: 2 },
      { cols: 3, rows: 2 },
      { cols: 3, rows: 3 },
      { cols: 3, rows: 3 },
      { cols: 4, rows: 3 },
      { cols: 4, rows: 4 },
    ]);
  });

  it("puts started, unfinished games on the board", () => {
    expect(isOnCourt("scheduled")).toBe(false);
    expect(isOnCourt("half1")).toBe(true);
    expect(isOnCourt("review")).toBe(true);
    expect(isOnCourt("final")).toBe(false);
  });

  it("orders by court number, not alphabetically", () => {
    const names: Record<number, string> = { 1: "Court 10", 2: "Court 2", 3: "Court 1" };
    const games = [1, 2, 3].map((c) => ({ court_id: c, slot_start: null }));
    expect(sortForBoard(games, (id) => names[id ?? 0]).map((g) => names[g.court_id])).toEqual([
      "Court 1",
      "Court 2",
      "Court 10",
    ]);
  });

  it("shows bonus from the opponent's 6th team foul, and always in overtime", () => {
    expect(bonusSides({ status: "half1", home_team_fouls: 6, away_team_fouls: 2 }, 300_000)).toEqual({
      home: false,
      away: true,
    });
    expect(bonusSides({ status: "overtime", home_team_fouls: 0, away_team_fouls: 0 }, 90_000)).toEqual({
      home: true,
      away: true,
    });
  });

  it("fills 9 tiles: up to 6 on court plus the next 3", () => {
    const n = (k: number, p: string) => Array.from({ length: k }, (_, i) => `${p}${i}`);
    const count = (t: { live: string[]; upcoming: string[] }) => [t.live.length, t.upcoming.length];
    expect(count(pickTiles(n(6, "l"), n(10, "u")))).toEqual([6, 3]);
    expect(count(pickTiles(n(2, "l"), n(10, "u")))).toEqual([2, 7]);
    expect(count(pickTiles(n(0, "l"), n(10, "u")))).toEqual([0, 9]);
    expect(count(pickTiles(n(6, "l"), n(1, "u")))).toEqual([6, 1]);
    expect(count(pickTiles(n(8, "l"), n(1, "u")))).toEqual([8, 1]);
    expect(count(pickTiles(n(8, "l"), n(5, "u")))).toEqual([6, 3]);
  });

  it("finds the next game on the same court", () => {
    const g = { id: "a", court_id: 1, slot_start: "2027-01-18T20:00:00Z" };
    const later = [
      { id: "b", court_id: 2, slot_start: "2027-01-18T20:20:00Z" },
      { id: "c", court_id: 1, slot_start: "2027-01-18T20:40:00Z" },
      { id: "d", court_id: 1, slot_start: "2027-01-18T20:20:00Z" },
    ];
    expect(nextOnCourt(g, later)?.id).toBe("d");
    expect(nextOnCourt({ ...g, court_id: 3 }, later)).toBeNull();
  });

  it("time bar: halves fill each side of the halftime dot, overtime has its own bar", () => {
    expect(gameProgress("half1", 7 * 60_000)).toEqual({ fraction: 0, halftimeDot: true });
    expect(gameProgress("half1", 0)?.fraction).toBe(0.5);
    expect(gameProgress("halftime", 60_000)?.fraction).toBe(0.5);
    expect(gameProgress("half2", 3.5 * 60_000)?.fraction).toBe(0.75);
    expect(gameProgress("overtime", 60_000)).toEqual({ fraction: 0.5, halftimeDot: false });
    expect(gameProgress("review", 0)).toBeNull();
  });
});

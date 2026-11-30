import { describe, expect, it } from "vitest";
import { bonusSides, gridFor, isOnCourt, sortForBoard } from "./shape";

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
});

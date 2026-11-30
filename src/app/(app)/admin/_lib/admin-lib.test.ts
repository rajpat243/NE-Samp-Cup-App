import { describe, expect, it } from "vitest";
import { generateRegularSeason } from "../../../../lib/tournament/schedule";
import { anyLive, buildGrid, toneOf, type GridGame } from "./grid";
import { toGameRows } from "./publish";
import { isBye, planBracket, roundName, rowWinner, syncBracket, type PlayoffRow } from "./bracket";
import { easternToUtc, fmtTime } from "./time";

const g = (id: string, court: number | null, at: string | null, status = "scheduled"): GridGame => ({
  id,
  court_id: court,
  slot_start: at,
  status,
  phase: "regular",
  home: "A",
  away: "B",
  home_score: 0,
  away_score: 0,
});

describe("grid", () => {
  const courts = [
    { id: 2, name: "Court 2" },
    { id: 1, name: "Court 1" },
  ];

  it("puts courts down the side and 20 minute slots across, including gaps", () => {
    const grid = buildGrid(courts, [
      g("a", 1, "2027-01-18T14:00:00Z"),
      g("b", 2, "2027-01-18T14:00:00Z"),
      g("c", 1, "2027-01-18T15:00:00Z"),
    ]);
    expect(grid.rows.map((r) => r.court.name)).toEqual(["Court 1", "Court 2"]);
    expect(grid.slots).toHaveLength(4); // 14:00, 14:20, 14:40, 15:00
    expect(grid.rows[0].cells.map((c) => c?.id ?? null)).toEqual(["a", null, null, "c"]);
    expect(grid.rows[1].cells[0]?.id).toBe("b");
  });

  it("gives off grid times their own column", () => {
    const grid = buildGrid(courts, [g("a", 1, "2027-01-18T14:00:00Z"), g("b", 1, "2027-01-18T14:30:00Z")]);
    expect(grid.slots.map((s) => s.slice(11, 16))).toEqual(["14:00", "14:20", "14:30"]);
  });

  it("separates unplaced games and clashes", () => {
    const grid = buildGrid(courts, [
      g("a", 1, "2027-01-18T14:00:00Z"),
      g("b", 1, "2027-01-18T14:00:00Z"),
      g("c", null, null),
      g("d", 9, "2027-01-18T14:00:00Z"),
    ]);
    expect(grid.clashes.map((x) => x.id)).toEqual(["b"]);
    expect(grid.unplaced.map((x) => x.id).sort()).toEqual(["c", "d"]);
  });

  it("maps statuses to colors", () => {
    expect(toneOf("scheduled")).toBe("upcoming");
    expect(toneOf("half2")).toBe("live");
    expect(toneOf("review")).toBe("live");
    expect(toneOf("final")).toBe("final");
    expect(anyLive([g("a", 1, null, "final"), g("b", 1, null, "halftime")])).toBe(true);
  });
});

describe("schedule publish mapping", () => {
  const teams = Array.from({ length: 12 }, (_, i) => `T${i}`);
  const preview = generateRegularSeason({ teamIds: teams, courts: 6, startsAt: new Date("2027-01-18T14:00:00Z") }).games.map(
    (x) => ({ ...x, startsAt: x.startsAt.toISOString() }),
  );

  it("maps court indexes to real court ids", () => {
    const rows = toGameRows(preview, [11, 12, 13, 14, 15, 16], teams);
    expect(rows).toHaveLength(24);
    expect(new Set(rows.map((r) => r.court_id))).toEqual(new Set([11, 12, 13, 14, 15, 16]));
    expect(rows.every((r) => r.phase === "regular")).toBe(true);
  });

  it("refuses when courts were removed or a team is gone", () => {
    expect(() => toGameRows(preview, [11, 12], teams)).toThrow(/Court/);
    expect(() => toGameRows(preview, [11, 12, 13, 14, 15, 16], teams.slice(1))).toThrow(/team/);
    expect(() => toGameRows([], [1], teams)).toThrow(/Nothing/);
  });

  it("refuses a preview with a conflict", () => {
    const bad = [...preview, { ...preview[0] }];
    expect(() => toGameRows(bad, [11, 12, 13, 14, 15, 16], teams)).toThrow(/conflict/);
  });
});

describe("bracket rows", () => {
  const ranked = (n: number) => Array.from({ length: n }, (_, i) => `S${i + 1}`);
  const finish = (rows: PlayoffRow[], round: number, index: number, home: number, away: number) =>
    rows.map((r) =>
      r.bracket_round === round && r.bracket_index === index
        ? { ...r, status: "final", home_score: home, away_score: away }
        : r,
    );
  const apply = (rows: PlayoffRow[]) => {
    const { updates } = syncBracket(rows);
    return rows.map((r) => {
      const u = updates.find((x) => x.bracket_round === r.bracket_round && x.bracket_index === r.bracket_index);
      return u ? { ...r, home_team_id: u.home_team_id, away_team_id: u.away_team_id } : r;
    });
  };

  it("plans every match of a 16 team bracket", () => {
    const rows = planBracket(ranked(20));
    expect(rows).toHaveLength(15);
    expect(rows.filter((r) => r.bracket_round === 1).map((r) => [r.home_team_id, r.away_team_id])[0]).toEqual(["S1", "S16"]);
    expect(rows.filter((r) => r.bracket_round > 1).every((r) => !r.home_team_id && !r.away_team_id)).toBe(true);
  });

  it("marks byes final and moves the top seeds on", () => {
    const rows = planBracket(ranked(12));
    const byes = rows.filter(isBye);
    expect(byes).toHaveLength(4);
    expect(byes.every((r) => r.status === "final")).toBe(true);
    expect(byes.map(rowWinner).sort()).toEqual(["S1", "S2", "S3", "S4"]);
    expect(rows.find((r) => r.bracket_round === 2 && r.bracket_index === 0)?.home_team_id).toBe("S1");
  });

  it("fills later rounds as results come in and crowns a champion", () => {
    let rows = planBracket(ranked(4));
    rows = finish(rows, 1, 0, 30, 20); // S1 beats S4
    rows = apply(rows);
    expect(rows.find((r) => r.bracket_round === 2)?.home_team_id).toBe("S1");
    expect(rows.find((r) => r.bracket_round === 2)?.away_team_id).toBeNull();
    rows = finish(rows, 1, 1, 18, 22); // S3 beats S2
    rows = apply(rows);
    const final = rows.find((r) => r.bracket_round === 2)!;
    expect([final.home_team_id, final.away_team_id]).toEqual(["S1", "S3"]);
    rows = finish(rows, 2, 0, 25, 27);
    expect(syncBracket(rows).champion).toBe("S3");
  });

  it("changes a later round when a result is corrected, unless it already started", () => {
    let rows = apply(finish(finish(planBracket(ranked(4)), 1, 0, 30, 20), 1, 1, 30, 20));
    rows = finish(rows, 1, 0, 10, 20); // corrected: S4 won
    expect(syncBracket(rows).updates[0].home_team_id).toBe("S4");
    rows = rows.map((r) => (r.bracket_round === 2 ? { ...r, status: "half1" } : r));
    expect(syncBracket(rows).updates).toEqual([]);
    expect(syncBracket(rows).conflicts).toHaveLength(1);
  });

  it("names rounds from the end", () => {
    expect([1, 2, 3, 4].map((r) => roundName(r, 4))).toEqual(["Round 1", "Quarterfinals", "Semifinals", "Final"]);
  });
});

describe("eastern time", () => {
  it("converts tournament day wall clock to UTC (EST in January)", () => {
    expect(easternToUtc("2027-01-18T09:00").toISOString()).toBe("2027-01-18T14:00:00.000Z");
    expect(fmtTime("2027-01-18T14:20:00Z")).toBe("9:20 AM");
  });
  it("handles daylight time", () => {
    expect(easternToUtc("2027-07-04T09:00").toISOString()).toBe("2027-07-04T13:00:00.000Z");
  });
});

describe("crewGaps", () => {
  it("needs at least one referee and one scorekeeper on each court in use", async () => {
    const { crewGaps } = await import("./crew");
    const courts = [
      { id: 1, name: "Court 1" },
      { id: 2, name: "Court 2" },
      { id: 3, name: "Court 3" },
    ];
    const crew = [
      { court_id: 1, duty: "ref" as const },
      { court_id: 1, duty: "clock" as const },
      { court_id: 2, duty: "stats" as const },
    ];
    expect(crewGaps(courts, crew, [1, 2, 3])).toEqual([
      "Court 2 needs a referee.",
      "Court 3 needs a referee and a scorekeeper.",
    ]);
    expect(crewGaps(courts, crew, [1])).toEqual([]);
  });
});

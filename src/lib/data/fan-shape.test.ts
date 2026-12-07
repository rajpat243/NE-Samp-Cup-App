import { describe, expect, it } from "vitest";
import {
  BYE,
  bracketFromGames,
  leaderSets,
  filterGames,
  groupByDate,
  latestUndismissed,
  parseContent,
  phaseLabel,
  rankLeaders,
  roundTitle,
  shortName,
  splitBold,
  teamBadge,
  teamRecord,
  toGameView,
  type GameRow,
  type LeaderRow,
} from "./fan-shape";

let n = 0;
function game(p: Omit<Partial<GameRow>, "home" | "away"> & { home?: string | null; away?: string | null }): GameRow {
  const { home = "A", away = "B", ...rest } = p;
  return {
    id: `g${++n}`,
    phase: "regular",
    round: 1,
    bracket_round: null,
    bracket_index: null,
    status: "scheduled",
    period: 0,
    slot_start: "2027-01-18T14:00:00Z",
    home_score: 0,
    away_score: 0,
    home_team_id: home,
    away_team_id: away,
    court: { name: "Court 1" },
    home: home ? { id: home, name: `${home} Team` } : null,
    away: away ? { id: away, name: `${away} Team` } : null,
    ...rest,
  };
}

describe("game views", () => {
  it("maps database status to live / upcoming / final and hides scores before tip", () => {
    expect(toGameView(game({ status: "scheduled" }))).toMatchObject({ status: "upcoming", home: { score: null } });
    expect(toGameView(game({ status: "halftime", home_score: 8, away_score: 6 }))).toMatchObject({
      status: "live",
      phaseLabel: "Halftime",
      home: { score: 8 },
    });
    expect(toGameView(game({ status: "review" })).status).toBe("review");
    expect(toGameView(game({ status: "final" })).status).toBe("final");
  });

  it("shows times and dates in Eastern time", () => {
    const v = toGameView(game({ slot_start: "2027-01-18T14:20:00Z" }));
    expect(v.time).toBe("9:20 AM");
    expect(v.dateLabel).toBe("Monday, January 18");
    expect(v.dateKey).toBe("2027-01-18");
  });

  it("labels overtimes", () => {
    expect(phaseLabel("overtime", 3)).toBe("Overtime");
    expect(phaseLabel("overtime", 4)).toBe("OT 2");
    expect(phaseLabel("scheduled", 0)).toBeNull();
  });

  it("groups by day, earliest first, untimed games last", () => {
    const groups = groupByDate(
      [
        game({ slot_start: "2027-01-18T16:00:00Z" }),
        game({ slot_start: null }),
        game({ slot_start: "2027-01-18T14:00:00Z", court: { name: "Court 2" } }),
        game({ slot_start: "2027-01-18T14:00:00Z", court: { name: "Court 10" } }),
      ].map(toGameView),
    );
    expect(groups.map((g) => g.dateKey)).toEqual(["2027-01-18", "tbd"]);
    expect(groups[0].games.map((g) => g.court)).toEqual(["Court 2", "Court 10", "Court 1"]);
  });

  it("filters by status, team and search text", () => {
    const views = [
      game({ home: "A", away: "B", status: "final" }),
      game({ home: "C", away: "D", status: "half1" }),
      game({ home: "B", away: "C" }),
    ].map(toGameView);
    expect(filterGames(views, { status: "live", query: "" })).toHaveLength(1);
    expect(filterGames(views, { status: "all", query: "", teamId: "B" })).toHaveLength(2);
    expect(filterGames(views, { status: "all", query: "d team" })).toHaveLength(1);
  });

  it("keeps games in score review under the Live filter", () => {
    const views = [game({ status: "review" }), game({ status: "final" })].map(toGameView);
    expect(filterGames(views, { status: "live", query: "" })).toHaveLength(1);
  });

  it("counts regular season wins and losses only", () => {
    const views = [
      game({ home: "A", away: "B", status: "final", home_score: 20, away_score: 10 }),
      game({ home: "C", away: "A", status: "final", home_score: 15, away_score: 9 }),
      game({ home: "A", away: "D", status: "half2", home_score: 30, away_score: 2 }),
      game({ home: "A", away: "E", status: "final", phase: "playoff", bracket_round: 1, bracket_index: 0, home_score: 30, away_score: 2 }),
    ].map(toGameView);
    expect(teamRecord("A", views)).toEqual({ wins: 1, losses: 1 });
  });

  it("makes team badges", () => {
    expect(teamBadge("Hartford Team 1")).toBe("HT1");
    expect(teamBadge("South Boston Team 12")).toBe("SBT1");
  });
});

describe("leaderboard", () => {
  const row = (name: string, pts: number, games = 4, extra: Partial<LeaderRow> = {}): LeaderRow => ({
    playerId: name,
    name,
    teamId: "t",
    teamName: "Team",
    games,
    pts,
    reb: 0,
    stl: 0,
    blk: 0,
    ...extra,
  });

  it("ranks highest first with shared ranks for ties and drops zeros", () => {
    const ranked = rankLeaders([row("Ann", 10), row("Bo", 22), row("Cy", 10), row("Di", 0), row("Ed", 3)], "pts");
    expect(ranked.map((r) => [r.name, r.rank])).toEqual([
      ["Bo", 1],
      ["Ann", 2],
      ["Cy", 2],
      ["Ed", 4],
    ]);
  });

  it("breaks equal values by fewer games played", () => {
    const ranked = rankLeaders([row("Ann", 10, 4), row("Bo", 10, 2)], "pts");
    expect(ranked[0].name).toBe("Bo");
  });

  it("ranks other stats", () => {
    const ranked = rankLeaders([row("Ann", 1, 4, { reb: 5 }), row("Bo", 9, 4, { reb: 7 })], "reb");
    expect(ranked.map((r) => r.value)).toEqual([7, 5]);
  });

  it("shortens names", () => {
    expect(shortName("Dhruv", "Patel")).toBe("Dhruv P.");
  });
});

describe("bracket", () => {
  it("titles rounds from the end", () => {
    expect([1, 2, 3, 4].map((r) => roundTitle(r, 4))).toEqual(["Round 1", "Quarterfinals", "Semifinals", "Final"]);
  });

  it("builds a 4 team bracket with seeds, winners and a champion", () => {
    const pg = (r: number, i: number, home: string, away: string, hs: number, as: number, status: GameRow["status"] = "final") =>
      game({ phase: "playoff", bracket_round: r, bracket_index: i, home, away, home_score: hs, away_score: as, status });
    const { rounds, champion, result } = bracketFromGames([
      pg(1, 0, "S1", "S4", 20, 10),
      pg(1, 1, "S2", "S3", 12, 18),
      pg(2, 0, "S1", "S3", 21, 19),
    ]);
    expect(rounds.map((r) => r.title)).toEqual(["Semifinals", "Final"]);
    expect(rounds[0].matches[0].top?.seed).toBe(1);
    expect(rounds[0].matches[0].bottom?.seed).toBe(4);
    expect(rounds[0].matches[1].winner).toBe("bottom");
    expect(rounds[1].matches[0].bottom?.seed).toBe(3);
    expect(champion?.name).toBe("S1 Team");
    expect(result).toMatchObject({ name: "S1 Team", seed: 1, score: 21, opponent: "S3 Team", opponentScore: 19 });
  });

  it("shows unplayed later rounds as TBD and no champion yet", () => {
    const { rounds, champion } = bracketFromGames([
      game({ phase: "playoff", bracket_round: 1, bracket_index: 0, home: "S1", away: "S4" }),
      game({ phase: "playoff", bracket_round: 1, bracket_index: 1, home: "S2", away: "S3" }),
    ]);
    expect(rounds[1].matches[0]).toEqual({ top: null, bottom: null });
    expect(rounds[0].matches[0].top?.score).toBeNull();
    expect(champion).toBeNull();
  });

  it("treats a one team first round game as a bye", () => {
    const { rounds } = bracketFromGames([
      game({ phase: "playoff", bracket_round: 1, bracket_index: 0, home: "S1", away: null }),
      game({ phase: "playoff", bracket_round: 1, bracket_index: 1, home: "S2", away: "S3" }),
    ]);
    expect(rounds[0].matches[0].bottom).toEqual(BYE);
    expect(rounds[0].matches[0].winner).toBe("top");
  });

  it("is empty with no playoff games", () => {
    expect(bracketFromGames([game({})]).rounds).toEqual([]);
  });
});

describe("content text", () => {
  it("parses headings, bullets and paragraphs", () => {
    expect(parseContent("# Saturday\n\n- 8:00 Check in\n- 9:00 Games\nBring water\n## Lunch")).toEqual([
      { kind: "heading", text: "Saturday" },
      { kind: "bullets", items: ["8:00 Check in", "9:00 Games"] },
      { kind: "para", text: "Bring water" },
      { kind: "heading", text: "Lunch" },
    ]);
  });

  it("splits bold runs", () => {
    expect(splitBold("Lunch at **12:30** sharp")).toEqual([
      { text: "Lunch at ", bold: false },
      { text: "12:30", bold: true },
      { text: " sharp", bold: false },
    ]);
  });
});

describe("announcements", () => {
  it("picks the newest one not yet dismissed", () => {
    const a = (id: string, createdAt: string) => ({ id, title: "", body: id, createdAt, when: "" });
    const list = [a("old", "2027-01-18T10:00:00Z"), a("new", "2027-01-18T12:00:00Z")];
    expect(latestUndismissed(list, new Set())?.id).toBe("new");
    expect(latestUndismissed(list, new Set(["new"]))?.id).toBe("old");
    expect(latestUndismissed(list, new Set(["new", "old"]))).toBeNull();
  });
});

describe("parseTimeline", () => {
  it("reads leading times as stops", async () => {
    const { parseTimeline } = await import("./fan-shape");
    const t = parseTimeline("9:00 AM | Breakfast and check in\n12-2 PM Rolling lunch\n5:55 PM · Final on Court 1");
    expect(t?.map((s) => [s.time, s.title])).toEqual([
      ["9:00 AM", "Breakfast and check in"],
      ["12-2 PM", "Rolling lunch"],
      ["5:55 PM", "Final on Court 1"],
    ]);
  });
  it("reads meal headings with trailing times and their items", async () => {
    const { parseTimeline } = await import("./fan-shape");
    const t = parseTimeline("## Lunch | 12:00 PM\n- Pav bhaji\n- Dal\n## Snacks | 3:00 PM\n- Samosa");
    expect(t).toEqual([
      { time: "12:00 PM", title: "Lunch", items: ["Pav bhaji", "Dal"] },
      { time: "3:00 PM", title: "Snacks", items: ["Samosa"] },
    ]);
  });
  it("returns null for text with no times", async () => {
    const { parseTimeline } = await import("./fan-shape");
    expect(parseTimeline("## Breakfast\n- Poha\n- Chai")).toBeNull();
  });
});

describe("games page order and live updates", () => {
  it("puts live and under review first, then upcoming soonest first, then results newest first", async () => {
    const { sectionGames } = await import("./fan-shape");
    const views = [
      game({ id: "f1", status: "final", slot_start: "2027-01-18T15:30:00Z" }),
      game({ id: "f2", status: "final", slot_start: "2027-01-18T15:50:00Z" }),
      game({ id: "l1", status: "half2", slot_start: "2027-01-18T16:10:00Z" }),
      game({ id: "r1", status: "review", slot_start: "2027-01-18T16:10:00Z" }),
      game({ id: "u2", slot_start: "2027-01-18T16:50:00Z" }),
      game({ id: "u1", slot_start: "2027-01-18T16:30:00Z" }),
    ].map(toGameView);
    const s = sectionGames(views);
    expect(s.live.map((g) => g.id).sort()).toEqual(["l1", "r1"]);
    expect(s.upcoming.map((g) => g.id)).toEqual(["u1", "u2"]);
    expect(s.final.map((g) => g.id)).toEqual(["f2", "f1"]);
  });
  it("applies a fresh score and status to a card", async () => {
    const { applyLiveRow } = await import("./fan-shape");
    const v = toGameView(game({ id: "g", status: "scheduled" }));
    const next = applyLiveRow(v, { id: "g", status: "half1", period: 1, home_score: 4, away_score: 2 });
    expect(next.status).toBe("live");
    expect(next.phaseLabel).toBe("1st half");
    expect([next.home.score, next.away.score]).toEqual([4, 2]);
  });
});

describe("bracket links", () => {
  it("links real matchups to their game with a status, but not byes", async () => {
    const { bracketFromGames } = await import("./fan-shape");
    const po = (id: string, i: number, status: string, home: string | null, away: string | null) =>
      game({ id, phase: "playoff", bracket_round: 1, bracket_index: i, status: status as GameRow["status"], home, away });
    const { rounds } = bracketFromGames([
      po("g0", 0, "half1", "A", "B"),
      po("g1", 1, "final", "C", null),
    ]);
    const [live, bye] = rounds[0].matches;
    expect(live.gameId).toBe("g0");
    expect(live.status).toBe("live");
    expect(bye.gameId).toBeUndefined();
  });
});

describe("leaderSets", () => {
  const line = (game_id: string, player_id: string, pts: number) => ({ game_id, player_id, team_id: "t1", pts, reb: 1, stl: 0, blk: 0 });
  const phaseOf = new Map<string, "regular" | "playoff">([
    ["r1", "regular"],
    ["r2", "regular"],
    ["p1", "playoff"],
  ]);
  const sets = leaderSets(
    [line("r1", "a", 10), line("r2", "a", 6), line("p1", "a", 20), line("p1", "b", 4), line("hidden", "b", 99)],
    phaseOf,
    new Map([["a", "A. Patel"]]),
    new Map([["t1", "Team 1"]]),
  );
  it("splits totals by regular season, everything and playoffs", () => {
    const a = (rows: typeof sets.all) => rows.find((r) => r.playerId === "a");
    expect(a(sets.regular)).toMatchObject({ pts: 16, games: 2, reb: 2, name: "A. Patel", teamName: "Team 1" });
    expect(a(sets.all)).toMatchObject({ pts: 36, games: 3 });
    expect(a(sets.playoff)).toMatchObject({ pts: 20, games: 1 });
  });
  it("skips games the viewer can't see", () => {
    expect(sets.regular.find((r) => r.playerId === "b")).toBeUndefined();
    expect(sets.all.find((r) => r.playerId === "b")).toMatchObject({ pts: 4, games: 1 });
  });
});

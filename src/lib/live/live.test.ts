import { describe, expect, it } from "vitest";
import {
  isRunningLate,
  sideResult,
  winnerSide,
  advanceLabel,
  boxScore,
  cardStatus,
  describeEvent,
  dutiesFor,
  eventBadge,
  formatSlotTime,
  groupAssignments,
  newerGame,
  officialsFor,
  periodLabel,
  recentPlays,
  teamTotals,
  upsertEvent,
} from "./derive";
import { formatShot, freshShotClock, shotPause, shotRemaining, shotReset, shotStart } from "./shotClock";
import type { GameRow, StatEvent, TeamSide } from "./types";

let nextId = 1;
const ev = (player: string, kind: StatEvent["kind"], value = 1, extra: Partial<StatEvent> = {}): StatEvent => ({
  id: nextId++,
  game_id: "g",
  player_id: player,
  team_id: "t1",
  kind,
  value,
  period: 1,
  created_at: "2027-01-18T14:00:00Z",
  voided_at: null,
  ...extra,
});

const team: TeamSide = {
  id: "t1",
  name: "Boston Team 1",
  players: [
    { id: "a", firstName: "Dhruv", lastName: "Patel", bkmsId: "1" },
    { id: "b", firstName: "Neel", lastName: "Joshi", bkmsId: "2" },
  ],
};

describe("box score", () => {
  it("adds up points by value and counts other stats, ignoring voided entries", () => {
    const events = [
      ev("a", "pts", 3),
      ev("a", "pts", 2),
      ev("a", "pts", 2, { voided_at: "x" }),
      ev("a", "reb"),
      ev("b", "stl"),
      ev("b", "blk"),
      ev("b", "pf"),
    ];
    const [a, b] = boxScore(team, events);
    expect(a).toMatchObject({ name: "Dhruv P.", pts: 5, reb: 1, status: "ok" });
    expect(b).toMatchObject({ pts: 0, stl: 1, blk: 1, pf: 1 });
    expect(teamTotals([a, b])).toEqual({ pts: 5, reb: 1, stl: 1, blk: 1, pf: 1 });
  });

  it("marks 5 personal fouls as fouled out and 2 techs or a flagrant as ejected", () => {
    expect(boxScore(team, Array.from({ length: 5 }, () => ev("a", "pf")))[0].status).toBe("fouled_out");
    expect(boxScore(team, [ev("a", "tech"), ev("a", "tech")])[0].status).toBe("ejected");
    expect(boxScore(team, [ev("a", "flagrant")])[0].status).toBe("ejected");
    expect(boxScore(team, [ev("a", "tech")])[0].status).toBe("ok");
  });
});

describe("plays", () => {
  it("describes and badges events", () => {
    expect(describeEvent({ kind: "pts", value: 1 })).toBe("Free throw");
    expect(describeEvent({ kind: "pts", value: 3 })).toBe("3 pointer");
    expect(eventBadge({ kind: "pts", value: 2 })).toBe("+2");
    expect(eventBadge({ kind: "flagrant", value: 1 })).toBe("FLG");
  });

  it("lists newest first without voided entries", () => {
    const list = [ev("a", "reb"), ev("a", "stl", 1, { voided_at: "x" }), ev("a", "blk")];
    expect(recentPlays(list).map((e) => e.kind)).toEqual(["blk", "reb"]);
  });

  it("upserts events by id in id order", () => {
    const a = ev("a", "reb");
    const b = ev("a", "stl");
    expect(upsertEvent([b], a).map((e) => e.id)).toEqual([a.id, b.id]);
    expect(upsertEvent([a, b], { ...a, voided_at: "now" })[0].voided_at).toBe("now");
  });
});

describe("game row helpers", () => {
  const base = { updated_at: "2027-01-18T14:00:00.000Z", home_score: 1 } as GameRow;
  it("keeps the newer of two copies", () => {
    const older = { ...base, updated_at: "2027-01-18T13:59:59.000Z", home_score: 0 };
    expect(newerGame(base, older).home_score).toBe(1);
    expect(newerGame(older, base).home_score).toBe(1);
  });

  it("labels periods and overtimes", () => {
    expect(periodLabel("half1", 1)).toBe("1st half");
    expect(periodLabel("overtime", 3)).toBe("Overtime");
    expect(periodLabel("overtime", 4)).toBe("OT2");
    expect(cardStatus("halftime")).toBe("live");
    expect(cardStatus("scheduled")).toBe("upcoming");
  });

  it("labels the advance button, mentioning OT on a tie", () => {
    expect(advanceLabel("half2", true)).toMatch(/OT/);
    expect(advanceLabel("half2", false)).toBe("End regulation");
    expect(advanceLabel("review", false)).toBeNull();
  });

  it("formats start times in tournament (Eastern) time", () => {
    expect(formatSlotTime("2027-01-18T14:00:00Z")).toBe("9:00 AM");
    expect(formatSlotTime(null)).toBe("");
  });
});

describe("officials", () => {
  const courtRows = [
    { court_id: 1, profile_id: "s", duty: "stats" as const },
    { court_id: 1, profile_id: "c", duty: "clock" as const },
    { court_id: 2, profile_id: "r", duty: "ref" as const },
  ];
  it("uses the court crew unless the game has overrides", () => {
    const g = { id: "g1", court_id: 1 };
    expect(dutiesFor(g, "s", courtRows, [])).toEqual(["stats"]);
    expect(dutiesFor(g, "r", courtRows, [])).toEqual([]);
    const overrides = [{ game_id: "g1", profile_id: "r", duty: "stats" as const }];
    expect(dutiesFor(g, "s", courtRows, overrides)).toEqual([]);
    expect(dutiesFor(g, "r", courtRows, overrides)).toEqual(["stats"]);
    expect(officialsFor({ id: "g2", court_id: 1 }, courtRows, overrides)).toHaveLength(2);
  });

  it("groups assignments into in progress, upcoming and previous", () => {
    const g = (status: GameRow["status"], slot: string) => ({ status, slot_start: slot });
    const groups = groupAssignments([
      g("final", "2027-01-18T14:00:00Z"),
      g("scheduled", "2027-01-18T15:00:00Z"),
      g("half1", "2027-01-18T14:20:00Z"),
      g("scheduled", "2027-01-18T14:40:00Z"),
      g("final", "2027-01-18T14:20:00Z"),
    ]);
    expect(groups.current).toHaveLength(1);
    expect(groups.upcoming.map((x) => x.slot_start)).toEqual(["2027-01-18T14:40:00Z", "2027-01-18T15:00:00Z"]);
    expect(groups.past[0].slot_start).toBe("2027-01-18T14:20:00Z");
  });
});

describe("shot clock", () => {
  it("counts down from 24 while running and holds when paused", () => {
    let s = shotStart(freshShotClock(), 1000);
    expect(shotRemaining(s, 11_000)).toBe(14_000);
    s = shotPause(s, 11_000);
    expect(shotRemaining(s, 99_000)).toBe(14_000);
  });

  it("resets to 24 and keeps running if it was running", () => {
    const running = shotStart(freshShotClock(), 0);
    const reset = shotReset(running, 20_000);
    expect(reset.running).toBe(true);
    expect(shotRemaining(reset, 21_000)).toBe(23_000);
    expect(shotReset(shotPause(running, 5000), 6000)).toEqual(freshShotClock());
  });

  it("won't start at zero and stops at zero", () => {
    const s = shotStart(freshShotClock(), 0);
    expect(shotRemaining(s, 30_000)).toBe(0);
    expect(shotStart({ running: false, anchorMs: null, remainingMs: 0 }, 0).running).toBe(false);
  });

  it("formats whole seconds, and tenths under 5", () => {
    expect(formatShot(24_000)).toBe("24");
    expect(formatShot(23_100)).toBe("24");
    expect(formatShot(4_350)).toBe("4.3");
    expect(formatShot(0)).toBe("0");
  });
});

describe("timeoutLeftMs", () => {
  it("counts down 30 seconds from the server start time", async () => {
    const { timeoutLeftMs } = await import("./derive");
    const start = Date.parse("2027-01-18T15:00:00Z");
    const g = { timeout_started_at: new Date(start).toISOString() };
    expect(timeoutLeftMs(g, start)).toBe(30_000);
    expect(timeoutLeftMs(g, start + 12_000)).toBe(18_000);
    expect(timeoutLeftMs(g, start + 31_000)).toBe(0);
    expect(timeoutLeftMs({ timeout_started_at: null }, start)).toBe(0);
  });
});

describe("cardStatus", () => {
  it("shows review separately from live", async () => {
    const { cardStatus } = await import("./derive");
    expect(cardStatus("review")).toBe("review");
    expect(cardStatus("half2")).toBe("live");
  });
});

describe("avatarFor", () => {
  it("gives each member the same picture every time and spreads players across the set", async () => {
    const { avatarFor, PLAYER_AVATARS } = await import("../avatars");
    expect(avatarFor("910001", "player")).toBe(avatarFor("910001", "player"));
    const used = new Set(Array.from({ length: 50 }, (_, i) => avatarFor(String(600000 + i), "player")));
    expect(used.size).toBe(PLAYER_AVATARS.length);
  });
});

describe("isRunningLate", () => {
  const at = "2027-01-18T21:00:00Z"; // 4:00 PM Eastern
  const t = Date.parse(at);
  it("flags a scheduled game more than 5 minutes past its start", () => {
    expect(isRunningLate({ status: "scheduled", slot_start: at }, t + 5 * 60_000 + 1_000)).toBe(true);
  });
  it("gives 5 minutes of slack after the start time", () => {
    expect(isRunningLate({ status: "scheduled", slot_start: at }, t + 60_000)).toBe(false);
    expect(isRunningLate({ status: "scheduled", slot_start: at }, t + 5 * 60_000)).toBe(false);
  });
  it("is not late before the start time or once started", () => {
    expect(isRunningLate({ status: "scheduled", slot_start: at }, t - 60_000)).toBe(false);
    expect(isRunningLate({ status: "half1", slot_start: at }, t + 10 * 60_000)).toBe(false);
    expect(isRunningLate({ status: "scheduled", slot_start: null }, t)).toBe(false);
  });
});

describe("winnerSide", () => {
  it("names the winner only once the game is final", () => {
    expect(winnerSide("final", 30, 21)).toBe("home");
    expect(winnerSide("final", 18, 25)).toBe("away");
    expect(winnerSide("half2", 30, 21)).toBeNull();
    expect(winnerSide("review", 30, 21)).toBeNull();
    expect(winnerSide("final", 20, 20)).toBeNull();
  });
  it("turns into win or loss per side", () => {
    expect(sideResult("home", "home")).toBe("win");
    expect(sideResult("home", "away")).toBe("loss");
    expect(sideResult(null, "away")).toBeNull();
  });
});

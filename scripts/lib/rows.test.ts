import { describe, expect, it } from "vitest";
import { cellText, normalizeHeader, parseMembers, parseTeams } from "./rows";
import { bkmsEmail, gateFor, normalizeBkmsId } from "../../src/lib/auth";

describe("auth helpers", () => {
  it("normalizes BKMS IDs", () => {
    expect(normalizeBkmsId(" 587269 ")).toBe("587269");
    expect(normalizeBkmsId(587269)).toBe("587269");
    expect(normalizeBkmsId("AB12")).toBe("ab12");
    expect(normalizeBkmsId("58 7269")).toBeNull();
    expect(normalizeBkmsId("x@y")).toBeNull();
    expect(normalizeBkmsId("")).toBeNull();
  });
  it("maps a BKMS ID to the hidden sign in email", () => {
    expect(bkmsEmail("587269")).toBe("587269@members.sampcup.com");
    expect(() => bkmsEmail("bad id")).toThrow();
  });
  it("gates restricted sections by role", () => {
    expect(gateFor("/admin")?.roles).toEqual(["admin"]);
    expect(gateFor("/scorekeeper/games/1")?.roles).toContain("scorekeeper");
    expect(gateFor("/referee")?.roles).toContain("admin");
    expect(gateFor("/administrator")).toBeNull();
    expect(gateFor("/home")).toBeNull();
  });
});

describe("cells and headers", () => {
  it("normalizes headers", () => {
    expect(normalizeHeader(" First Name ")).toBe("first_name");
    expect(normalizeHeader("BKMS-ID")).toBe("bkms_id");
    expect(normalizeHeader("Player 1 (BKMS ID)")).toBe("player_1_bkms_id");
  });
  it("reads Excel cell shapes", () => {
    expect(cellText(587269)).toBe("587269");
    expect(cellText({ richText: [{ text: "Raj" }, { text: "bhai" }] })).toBe("Rajbhai");
    expect(cellText({ formula: "A1", result: 42 })).toBe("42");
    expect(cellText(null)).toBe("");
  });
});

describe("parseMembers", () => {
  it("accepts players without a password and defaults the role", () => {
    const { members, errors } = parseMembers([
      { bkms_id: 1001, first_name: "Test", last_name: "Player", size: "M", center: "Hartford" },
    ]);
    expect(errors).toEqual([]);
    expect(members[0]).toMatchObject({ bkmsId: "1001", role: "player", password: null, line: 2 });
  });

  it("requires staff to have their own password", () => {
    const { errors } = parseMembers([
      { bkms_id: "1", first_name: "A", last_name: "B", size: "M", role: "Scorekeeper" },
      { bkms_id: "2", first_name: "A", last_name: "B", size: "M", role: "admin", password: "abc" },
    ]);
    expect(errors.map((e) => e.line)).toEqual([2, 3]);
    expect(errors[0].message).toMatch(/scorekeepers need their own password/);
    expect(errors[1].message).toMatch(/at least 6/);
  });

  it("rejects bad roles, missing names and duplicate IDs; skips blank lines", () => {
    const { members, errors } = parseMembers([
      { bkms_id: "1", first_name: "A", last_name: "B", size: "M" },
      { bkms_id: "", first_name: "", last_name: "", center: "" },
      { bkms_id: "1", first_name: "C", last_name: "D", size: "M" },
      { bkms_id: "3", first_name: "", last_name: "D", size: "M", role: "coach" },
    ]);
    expect(members).toHaveLength(1);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatchObject({ line: 4 });
    expect(errors[0].message).toMatch(/also on row 2/);
    expect(errors[1].message).toMatch(/first_name is missing/);
    expect(errors[1].message).toMatch(/role "coach"/);
  });
});

describe("parseMembers roles, staff passwords and sizes", () => {
  it("accepts the role spellings people type", () => {
    const { members, errors } = parseMembers(
      [
        { bkms_id: "1", first_name: "A", last_name: "B", size: "M", role: "Ref" },
        { bkms_id: "2", first_name: "A", last_name: "B", size: "M", role: "Referee" },
        { bkms_id: "3", first_name: "A", last_name: "B", size: "M", role: "Score Keeper" },
        { bkms_id: "4", first_name: "A", last_name: "B", size: "M", role: " PLAYER " },
      ],
      { sharedStaffPassword: true },
    );
    expect(errors).toEqual([]);
    expect(members.map((m) => m.role)).toEqual(["referee", "referee", "scorekeeper", "player"]);
  });

  it("lets staff leave the password blank when a shared staff password is set", () => {
    const rows = [{ bkms_id: "1", first_name: "A", last_name: "B", size: "M", role: "ref" }];
    expect(parseMembers(rows).errors[0].message).toMatch(/STAFF_PASSWORD/);
    expect(parseMembers(rows, { sharedStaffPassword: true }).members[0]).toMatchObject({ role: "referee", password: null });
  });

  it("reads the size under common headers and the spellings people type", () => {
    const { members, errors } = parseMembers([
      { bkms_id: "1", first_name: "A", last_name: "B", size: "l" },
      { bkms_id: "2", first_name: "A", last_name: "B", shirt_size: "xl" },
      { bkms_id: "3", first_name: "A", last_name: "B", clothing_size: "Youth M" },
      { bkms_id: "4", first_name: "A", last_name: "B", size: "XXL" },
      { bkms_id: "5", first_name: "A", last_name: "B", size: "Medium" },
    ]);
    expect(errors).toEqual([]);
    expect(members.map((m) => m.shirtSize)).toEqual(["L", "XL", "YM", "2XL", "M"]);
  });

  it("requires a valid size for everyone", () => {
    const { members, errors } = parseMembers([
      { bkms_id: "1", first_name: "A", last_name: "B" },
      { bkms_id: "2", first_name: "A", last_name: "B", size: "huge" },
    ]);
    expect(members).toEqual([]);
    expect(errors[0]).toMatchObject({ line: 2 });
    expect(errors[0].message).toMatch(/size is missing/);
    expect(errors[1].message).toMatch(/size "huge" must be one of/);
  });
});

describe("parseTeams", () => {
  let next = 0;
  const row = (name: string, ...players: (string | number)[]) => ({
    team_number: ++next,
    team_name: name,
    center: "Hartford",
    ...Object.fromEntries(players.map((p, i) => [`player${i + 1}`, p])),
  });

  it("accepts 3 and 4 player teams", () => {
    const { teams, errors } = parseTeams([row("Hartford Team 1", 1, 2, 3), row("Hartford Team 2", 4, 5, 6, 7)]);
    expect(errors).toEqual([]);
    expect(teams.map((t) => t.bkmsIds.length)).toEqual([3, 4]);
  });

  it("rejects small teams, a player on two teams, duplicate names and unknown members", () => {
    const known = new Set(["1", "2", "3", "4", "5", "6"]);
    const { teams, errors } = parseTeams(
      [row("A", 1, 2, 3), row("B", 3, 4, 5), row("E", 4, 5, 6), row("C", 4, 5), row("D", 4, 5, 99)],
      known,
    );
    expect(teams.map((t) => t.name)).toEqual(["A", "E"]);
    const byLine = Object.fromEntries(errors.map((e) => [e.line, e.message]));
    expect(byLine[3]).toMatch(/3 is already on the team on row 2/);
    expect(byLine[5]).toMatch(/4 is already on the team on row 4/);
    expect(byLine[6]).toMatch(/99 is not an imported member/);
  });

  it("flags duplicate team names case insensitively", () => {
    const { errors } = parseTeams([row("Edison", 1, 2, 3), row("EDISON", 4, 5, 6)]);
    expect(errors[0].message).toMatch(/also on row 2/);
  });

  it("needs at least 3 players", () => {
    const { errors } = parseTeams([row("Tiny", 1, 2)]);
    expect(errors[0].message).toMatch(/at least 3 players \(found 2\)/);
  });
});

describe("parseTeams team numbers", () => {
  const row = (team_number: unknown, name: string) => ({ team_number, team_name: name, center: "Boston", player1: 1, player2: 2, player3: 3 });
  it("reads the team number used to match teams", () => {
    const { teams, errors } = parseTeams([row(12, "Boston 12")]);
    expect(errors).toEqual([]);
    expect(teams[0]).toMatchObject({ number: 12, name: "Boston 12" });
  });
  it("rejects missing, invalid and duplicate numbers", () => {
    const rows = [
      row("", "No number"),
      row("x", "Bad number"),
      { ...row(5, "Five"), player1: 11, player2: 12, player3: 13 },
      { ...row(5, "Also five"), player1: 21, player2: 22, player3: 23 },
    ];
    const { teams, errors } = parseTeams(rows);
    expect(teams.map((t) => t.name)).toEqual(["Five"]);
    const msgs = errors.map((e) => e.message).join(" | ");
    expect(msgs).toMatch(/team_number is missing/);
    expect(msgs).toMatch(/must be a whole number/);
    expect(msgs).toMatch(/team number 5 is also on row/);
  });
});

describe("parseTeams with player names in the sheet", () => {
  it("matches players by BKMS ID and ignores name columns", () => {
    const { teams, errors } = parseTeams([
      {
        team_number: 1,
        team_name: "Hartford Hawks",
        center: "Hartford",
        player_1_name: "Raj Patel",
        player_1_bkms_id: 101,
        player_2_name: "Dev Shah",
        player_2_bkms_id: 102,
        player3_name: "Amit Patel",
        player3: 103,
      },
    ]);
    expect(errors).toEqual([]);
    expect(teams[0].bkmsIds).toEqual(["101", "102", "103"]);
  });

  it("reads the center from a Team Center column", () => {
    const { teams } = parseTeams([{ team_number: 1, team_name: "Hartford Heros", team_center: "Hartford", player1: 1, player2: 2, player3: 3 }]);
    expect(teams[0].center).toBe("Hartford");
  });
});

describe("parseTeams with one block of rows per team", () => {
  const blank = { team_number: "", team_name: "", team_center: "", player: "", first_name: "", last_name: "", bkms_id: "" };
  const r = (fields: Record<string, unknown>) => ({ ...blank, ...fields });

  it("folds each team's player rows, from a CSV with the team listed once", () => {
    const { teams, errors } = parseTeams([
      r({ team_number: 1, team_name: "Hawks", team_center: "Hartford", player: 1, bkms_id: "101" }),
      r({ player: 2, bkms_id: "102" }),
      r({ player: 3, bkms_id: "103" }),
      r({ player: 4 }),
      r({ team_number: 2, team_name: "Owls", team_center: "Edison", player: 1, bkms_id: "201" }),
      r({ player: 2, bkms_id: "202" }),
      r({ player: 3, bkms_id: "203" }),
      r({ player: 4, bkms_id: "204" }),
      r({ team_number: 3, player: 1 }),
      r({ player: 2 }),
    ]);
    expect(errors).toEqual([]);
    expect(teams.map((t) => [t.number, t.name, t.center, t.bkmsIds, t.line])).toEqual([
      [1, "Hawks", "Hartford", ["101", "102", "103"], 2],
      [2, "Owls", "Edison", ["201", "202", "203", "204"], 6],
    ]);
  });

  it("treats a repeated number (merged cells) as the same team", () => {
    const { teams } = parseTeams([
      r({ team_number: 5, team_name: "Five", bkms_id: "1" }),
      r({ team_number: 5, team_name: "Five", bkms_id: "2" }),
      r({ team_number: 5, team_name: "Five", bkms_id: "3" }),
    ]);
    expect(teams).toHaveLength(1);
    expect(teams[0].bkmsIds).toEqual(["1", "2", "3"]);
  });

  it("still catches a player on two teams", () => {
    const { errors } = parseTeams([
      r({ team_number: 1, team_name: "A", bkms_id: "1" }),
      r({ bkms_id: "2" }),
      r({ bkms_id: "3" }),
      r({ team_number: 2, team_name: "B", bkms_id: "3" }),
      r({ bkms_id: "4" }),
      r({ bkms_id: "5" }),
    ]);
    expect(errors[0]).toMatchObject({ line: 5 });
    expect(errors[0].message).toMatch(/3 is already on the team on row 2/);
  });
});

import { describe, expect, it } from "vitest";
import { assignCourts, parseOfficials, type OfficialRow } from "./officials";

const o = (bkmsId: string, role: "referee" | "scorekeeper", court: number | null = null, line = 2): OfficialRow => ({
  line,
  bkmsId,
  role,
  court,
});

describe("parseOfficials", () => {
  it("keeps refs and scorekeepers, skips others, reads court text", () => {
    const { officials, errors } = parseOfficials(
      [
        { bkms_id: "100", role: "referee", court: "Court 2" },
        { bkms_id: "101", role: "Scorekeeper", court: 3 },
        { bkms_id: "102", role: "player" },
        { bkms_id: "103", role: "referee", court: "" },
      ],
      6,
    );
    expect(errors).toEqual([]);
    expect(officials.map((x) => [x.bkmsId, x.role, x.court])).toEqual([
      ["100", "referee", 2],
      ["101", "scorekeeper", 3],
      ["103", "referee", null],
    ]);
  });
  it("flags courts that don't exist", () => {
    const { errors } = parseOfficials([{ bkms_id: "100", role: "referee", court: "Court 9" }], 6);
    expect(errors[0].message).toMatch(/between 1 and 6/);
  });
});

describe("assignCourts", () => {
  it("spreads people evenly and fills stats before clock", () => {
    const people = [
      ...["r1", "r2", "r3", "r4"].map((id) => o(id, "referee")),
      ...["k1", "k2", "k3"].map((id) => o(id, "scorekeeper")),
    ];
    const { assignments, problems } = assignCourts(people, 2);
    expect(problems).toEqual([]);
    const at = (c: number, d: string) => assignments.filter((a) => a.court === c && a.duty === d).map((a) => a.bkmsId);
    expect(at(1, "ref")).toHaveLength(2);
    expect(at(2, "ref")).toHaveLength(2);
    expect(at(1, "stats")).toEqual(["k1"]);
    expect(at(2, "stats")).toEqual(["k2"]);
    expect(at(1, "clock")).toEqual(["k3"]);
  });
  it("honours a chosen court", () => {
    const { assignments } = assignCourts([o("r1", "referee", 2), o("k1", "scorekeeper", 2), o("r2", "referee"), o("k2", "scorekeeper")], 2);
    expect(assignments.find((a) => a.bkmsId === "r1")?.court).toBe(2);
    expect(assignments.find((a) => a.bkmsId === "r2")?.court).toBe(1);
  });
  it("requires at least one ref and one scorekeeper per court", () => {
    const { problems } = assignCourts([o("r1", "referee"), o("k1", "scorekeeper")], 3);
    expect(problems).toEqual(expect.arrayContaining(["Court 2 has no referee", "Court 3 has no scorekeeper"]));
  });
  it("refuses a third scorekeeper on one court", () => {
    const { problems } = assignCourts(["a", "b", "c"].map((id) => o(id, "scorekeeper", 1)), 1);
    expect(problems.some((p) => /already has 2 scorekeepers/.test(p))).toBe(true);
  });
});

import ExcelJS from "exceljs";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readRows } from "./io";
import { parseMembers, parseTeams } from "./rows";

const TEMPLATES = path.resolve(__dirname, "../../templates");

/** Opens a template, types rows into its first sheet the way an organizer would, and saves a copy. */
async function fill(file: string, rows: (string | number)[][]) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path.join(TEMPLATES, file));
  const ws = wb.worksheets[0];
  rows.forEach((r, i) => ws.getRow(i + 2).values = r);
  const out = path.join(mkdtempSync(path.join(tmpdir(), "tmpl-")), file);
  await wb.xlsx.writeFile(out);
  return out;
}

describe.skipIf(!existsSync(TEMPLATES))("Excel templates", () => {
  it("a blank delegates template imports nothing and raises no errors", async () => {
    const { members, errors } = parseMembers(await readRows(path.join(TEMPLATES, "delegates-template.xlsx")));
    expect(errors).toEqual([]);
    expect(members).toEqual([]);
  });

  it("a filled delegates template imports cleanly", async () => {
    const file = await fill("delegates-template.xlsx", [
      ["000123", "Raj", "Patel", "Hartford", "player", "L"],
      ["612044", "Dev", "Shah", "Edison", "ref", "XL"],
      ["700001", "Om", "Desai", "Boston", "scorekeeper", "YM", "secret-pass"],
    ]);
    const { members, errors } = parseMembers(await readRows(file), { sharedStaffPassword: true });
    expect(errors).toEqual([]);
    expect(members.map((m) => [m.bkmsId, m.role, m.center, m.shirtSize, m.password])).toEqual([
      ["000123", "player", "Hartford", "L", null],
      ["612044", "referee", "Edison", "XL", null],
      ["700001", "scorekeeper", "Boston", "YM", "secret-pass"],
    ]);
  });

  it("a filled teams template imports cleanly, matching players by BKMS ID", async () => {
    const file = await fill("teams-template.xlsx", [
      [1, "Hartford Heros", "Hartford", "000123", "Raj", "Patel", "612044", "Dev", "Shah", "700001", "Om", "Desai"],
      [2, "Naak ane Mitro", "Edison", "800001", "A", "B", "800002", "C", "D", "800003", "E", "F", "800004", "G", "H"],
    ]);
    const { teams, errors } = parseTeams(await readRows(file));
    expect(errors).toEqual([]);
    expect(teams.map((t) => [t.number, t.name, t.center, t.bkmsIds])).toEqual([
      [1, "Hartford Heros", "Hartford", ["000123", "612044", "700001"]],
      [2, "Naak ane Mitro", "Edison", ["800001", "800002", "800003", "800004"]],
    ]);
  });
});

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

  it("a blank teams template (35 prefilled numbers) imports nothing and raises no errors", async () => {
    const { teams, errors } = parseTeams(await readRows(path.join(TEMPLATES, "teams-template.xlsx")));
    expect(errors).toEqual([]);
    expect(teams).toEqual([]);
  });

  it("a filled teams template imports cleanly, one block of 4 rows per team", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.join(TEMPLATES, "teams-template.xlsx"));
    const ws = wb.worksheets[0];
    // Team 1 in rows 2-5 (3 players), team 2 in rows 6-9 (4 players). Name and center go in the merged box.
    ws.getCell("B2").value = "Hartford Heros";
    ws.getCell("C2").value = "Hartford";
    ["000123", "612044", "700001"].forEach((id, i) => (ws.getCell(`G${2 + i}`).value = id));
    ws.getCell("E2").value = "Raj";
    ws.getCell("B6").value = "Naak ane Mitro";
    ws.getCell("C6").value = "Edison";
    ["800001", "800002", "800003", "800004"].forEach((id, i) => (ws.getCell(`G${6 + i}`).value = id));
    const out = path.join(mkdtempSync(path.join(tmpdir(), "tmpl-")), "teams.xlsx");
    await wb.xlsx.writeFile(out);
    const { teams, errors } = parseTeams(await readRows(out));
    expect(errors).toEqual([]);
    expect(teams.map((t) => [t.number, t.name, t.center, t.bkmsIds])).toEqual([
      [1, "Hartford Heros", "Hartford", ["000123", "612044", "700001"]],
      [2, "Naak ane Mitro", "Edison", ["800001", "800002", "800003", "800004"]],
    ]);
  });

  it("flags a stacked team with a name but too few players, on its first row", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.join(TEMPLATES, "teams-template.xlsx"));
    const ws = wb.worksheets[0];
    ws.getCell("B10").value = "Short Team";
    ws.getCell("G10").value = "900001";
    const out = path.join(mkdtempSync(path.join(tmpdir(), "tmpl-")), "teams.xlsx");
    await wb.xlsx.writeFile(out);
    const { errors } = parseTeams(await readRows(out));
    expect(errors).toEqual([{ line: 10, message: expect.stringMatching(/at least 3 players \(found 1\)/) }]);
  });
});

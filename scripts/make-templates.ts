/**
 * Builds the blank Excel templates the organizers fill in before the event.
 *
 *   npx tsx scripts/make-templates.ts
 *
 * Writes templates/delegates-template.xlsx and templates/teams-template.xlsx.
 * The first sheet of each is the one the import scripts read, so it holds
 * only the header row; examples and column notes live on the Instructions sheet.
 */
import ExcelJS from "exceljs";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { CLOTHING_SIZES } from "../src/lib/sizes";

const OUT = path.resolve(process.cwd(), "templates");
const ROWS = 600; // rows that get the dropdowns
const NAVY = "FF0A1F44";
const ORANGE = "FFF2762E";

const ROLES = ["player", "ref", "scorekeeper", "admin"];
const SIZES = [...CLOTHING_SIZES];

type Col = { header: string; width: number; note: string; example: [string, string] };

function dataSheet(wb: ExcelJS.Workbook, name: string, cols: Col[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.header, width: c.width }));
  const head = ws.getRow(1);
  head.height = 22;
  head.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    cell.alignment = { vertical: "middle" };
  });
  // Keep BKMS IDs as text so leading zeros survive.
  cols.forEach((c, i) => {
    if (/bkms id/i.test(c.header)) ws.getColumn(i + 1).numFmt = "@";
  });
  return ws;
}

function dropdown(ws: ExcelJS.Worksheet, col: number, values: string[], title: string) {
  const letter = ws.getColumn(col).letter;
  for (let r = 2; r <= ROWS; r++) {
    ws.getCell(`${letter}${r}`).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [`"${values.join(",")}"`],
      showErrorMessage: true,
      errorTitle: title,
      error: `Pick one of: ${values.join(", ")}`,
    };
  }
}

function instructions(wb: ExcelJS.Workbook, intro: string[], cols: Col[]) {
  const ws = wb.addWorksheet("Instructions");
  ws.columns = [{ width: 26 }, { width: 70 }, { width: 22 }, { width: 22 }];
  let r = 1;
  for (const line of intro) {
    const row = ws.getRow(r++);
    row.getCell(1).value = line;
    if (r === 2) row.getCell(1).font = { bold: true, size: 14, color: { argb: NAVY } };
  }
  r++;
  const head = ws.getRow(r++);
  ["Column", "What to put in it", "Example 1", "Example 2"].forEach((h, i) => {
    const cell = head.getCell(i + 1);
    cell.value = h;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ORANGE } };
  });
  for (const c of cols) {
    const row = ws.getRow(r++);
    row.getCell(1).value = c.header;
    row.getCell(1).font = { bold: true };
    row.getCell(2).value = c.note;
    row.getCell(2).alignment = { wrapText: true, vertical: "top" };
    row.getCell(3).value = c.example[0];
    row.getCell(4).value = c.example[1];
  }
}

async function delegates() {
  const cols: Col[] = [
    { header: "BKMS ID", width: 14, note: "Required. This is the person's login and how they are matched. Numbers and letters only.", example: ["587269", "612044"] },
    { header: "First Name", width: 16, note: "Required.", example: ["Raj", "Dev"] },
    { header: "Last Name", width: 16, note: "Required.", example: ["Patel", "Shah"] },
    { header: "Center", width: 18, note: "The person's center. Shown on their profile and used to filter announcements and the smruti bhet list.", example: ["Hartford", "Edison"] },
    { header: "Role", width: 14, note: "player, ref or scorekeeper (admin for organizers). Blank means player. Pick from the dropdown.", example: ["player", "ref"] },
    { header: "Size", width: 10, note: "Required for everyone. Smruti bhet clothing size (YS YM YL S M L XL 2XL 3XL). Pick from the dropdown. Shows next to each person in the admin pages.", example: ["L", "XL"] },
    {
      header: "Password",
      width: 16,
      note: "Optional, usually left blank. Players get the shared player password and refs/scorekeepers the shared staff password. Fill in only to give someone their own (at least 6 characters).",
      example: ["", ""],
    },
  ];
  const wb = new ExcelJS.Workbook();
  const ws = dataSheet(wb, "Delegates", cols);
  dropdown(ws, 5, ROLES, "Role");
  dropdown(ws, 6, SIZES, "Size");
  instructions(
    wb,
    [
      "Samp Cup 2027 delegates sheet",
      "One row per person: every player, ref, scorekeeper and organizer. Fill in the Delegates sheet only (the first tab).",
      "Don't rename or reorder the header row. Extra columns are ignored. The examples below are not imported.",
    ],
    cols,
  );
  await wb.xlsx.writeFile(path.join(OUT, "delegates-template.xlsx"));
}

const TEAM_COUNT = 35; // prefilled team numbers; add more blocks below if needed
const SLOTS = 4;

async function teams() {
  const cols: Col[] = [
    { header: "Team Number", width: 9, note: "Prefilled 1 to 35. The app matches teams by this number, so keep it the same if you resend the sheet. Teams left without a name or players are skipped.", example: ["1", "2"] },
    { header: "Team Name", width: 26, note: "Required for each team you use. Type it once, in the big box on the left of the team's 4 rows.", example: ["Hartford Heros", "Naak ane Mitro"] },
    { header: "Team Center", width: 18, note: "The team's center, once per team. Shown on the team page and My Team.", example: ["Hartford", "Edison"] },
    { header: "Player", width: 8, note: "Slot number (1 to 4). Leave as is.", example: ["1", "2"] },
    { header: "First Name", width: 16, note: "For your reference only; the app uses the BKMS ID.", example: ["Raj", "Dev"] },
    { header: "Last Name", width: 16, note: "For your reference only.", example: ["Patel", "Shah"] },
    { header: "BKMS ID", width: 14, note: "Required for each player. Fill 3 or 4 slots per team; leave slot 4 empty for a 3 player team. Must match the delegates sheet. A player can only be on one team.", example: ["587269", "612044"] },
  ];
  const wb = new ExcelJS.Workbook();
  const ws = dataSheet(wb, "Teams", cols);
  const thin = { style: "thin" as const, color: { argb: "FFB8C2D6" } };
  const thick = { style: "medium" as const, color: { argb: NAVY } };
  for (let t = 0; t < TEAM_COUNT; t++) {
    const top = 2 + t * SLOTS;
    const bottom = top + SLOTS - 1;
    const shade = t % 2 ? "FFF3F5FA" : "FFFFFFFF";
    for (let r = top; r <= bottom; r++) {
      const row = ws.getRow(r);
      row.getCell(4).value = r - top + 1;
      for (let c = 1; c <= cols.length; c++) {
        const cell = row.getCell(c);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: shade } };
        cell.border = { left: thin, right: thin, top: r === top ? thick : thin, bottom: r === bottom ? thick : thin };
      }
      row.getCell(4).alignment = { horizontal: "center" };
      row.getCell(4).font = { color: { argb: "FF6B7280" } };
    }
    ws.getCell(top, 1).value = t + 1;
    for (const c of [1, 2, 3]) {
      ws.mergeCells(top, c, bottom, c);
      const cell = ws.getCell(top, c);
      cell.alignment = { vertical: "middle", horizontal: c === 1 ? "center" : "left", wrapText: true };
      if (c === 1) cell.font = { bold: true, size: 13, color: { argb: NAVY } };
      if (c === 2) cell.font = { bold: true };
    }
  }
  instructions(
    wb,
    [
      "Samp Cup 2027 teams sheet",
      "Each team has one block of 4 rows on the Teams tab: number, name and center once on the left, then up to 4 players. Fill 3 or 4 players per team.",
      "Import the delegates sheet first: every BKMS ID here must already be in it. Don't rename the header row. The examples below are not imported.",
    ],
    cols,
  );
  await wb.xlsx.writeFile(path.join(OUT, "teams-template.xlsx"));
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  await delegates();
  await teams();
  console.log(`Wrote ${path.join(OUT, "delegates-template.xlsx")} and teams-template.xlsx`);
}

void main();

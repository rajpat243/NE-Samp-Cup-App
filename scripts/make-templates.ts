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

async function teams() {
  const players = [1, 2, 3, 4].flatMap((n): Col[] => [
    {
      header: `Player ${n} BKMS ID`,
      width: 16,
      note: n <= 3 ? `Required. Player ${n}'s BKMS ID. Players are matched by this, so it must match the delegates sheet.` : "Optional (teams have 3 or 4 players).",
      example: [String(587269 + n), String(612044 + n)],
    },
    { header: `Player ${n} First Name`, width: 16, note: "For your reference only; the app uses the BKMS ID.", example: [["Raj", "Dev", "Om", "Neel"][n - 1], ["Arjun", "Het", "Jay", "Meet"][n - 1]] },
    { header: `Player ${n} Last Name`, width: 16, note: "For your reference only.", example: ["Patel", "Shah"] },
  ]);
  const cols: Col[] = [
    { header: "Team Number", width: 13, note: "Required. A unique number for each team (1, 2, 3...). The app matches teams by this number, so keep it the same if you resend the sheet.", example: ["1", "2"] },
    { header: "Team Name", width: 24, note: "Required. Shown everywhere in the app. Can be changed later without losing anything.", example: ["Hartford Heros", "Naak ane Mitro"] },
    { header: "Team Center", width: 18, note: "The team's center. Shown on the team page and My Team.", example: ["Hartford", "Edison"] },
    ...players,
  ];
  const wb = new ExcelJS.Workbook();
  dataSheet(wb, "Teams", cols);
  instructions(
    wb,
    [
      "Samp Cup 2027 teams sheet",
      "One row per team. Fill in the Teams sheet only (the first tab). Import the delegates sheet first: every player here must already be in it.",
      "A player can only be on one team. The examples below are not imported.",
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

import { cellText, type RawRow, type RowError } from "./rows";
import { normalizeBkmsId } from "../../src/lib/auth";

export type OfficialRole = "referee" | "scorekeeper";
export type OfficialRow = { line: number; bkmsId: string; role: OfficialRole; court: number | null };
export type Duty = "ref" | "stats" | "clock";
export type Assignment = { bkmsId: string; court: number; duty: Duty };

/** Courts need at least this many of each to run a game. */
export const MIN_REFS_PER_COURT = 1;
export const MIN_KEEPERS_PER_COURT = 1;

/**
 * Reads referee and scorekeeper rows (other roles are skipped, so the same
 * file can go through import:members first). `court` may be blank, a number,
 * or text like "Court 3".
 */
export function parseOfficials(rows: RawRow[], courts: number): { officials: OfficialRow[]; errors: RowError[] } {
  const officials: OfficialRow[] = [];
  const errors: RowError[] = [];
  rows.forEach((row, i) => {
    const line = i + 2; // header is line 1
    const role = cellText(row.role).toLowerCase();
    if (role !== "referee" && role !== "scorekeeper") return;
    const bkmsId = normalizeBkmsId(cellText(row.bkms_id));
    if (!bkmsId) {
      errors.push({ line, message: "missing or invalid bkms_id" });
      return;
    }
    const rawCourt = cellText(row.court);
    let court: number | null = null;
    if (rawCourt) {
      const n = Number(/(\d+)/.exec(rawCourt)?.[1]);
      if (!Number.isInteger(n) || n < 1 || n > courts) {
        errors.push({ line, message: `court "${rawCourt}" is not between 1 and ${courts}` });
        return;
      }
      court = n;
    }
    officials.push({ line, bkmsId, role, court });
  });
  return { officials, errors };
}

/**
 * Puts every official on a court. People with a court keep it; everyone else
 * fills the court that needs them most. Scorekeepers take the stats seat first,
 * then the clock seat; a court has at most one of each. Returns problems instead
 * of throwing so the script can show them all at once.
 */
export function assignCourts(officials: OfficialRow[], courts: number): { assignments: Assignment[]; problems: string[] } {
  const refs = new Map<number, string[]>();
  const keepers = new Map<number, string[]>();
  for (let c = 1; c <= courts; c++) {
    refs.set(c, []);
    keepers.set(c, []);
  }
  const problems: string[] = [];

  const place = (o: OfficialRow, court: number) => {
    const list = (o.role === "referee" ? refs : keepers).get(court)!;
    if (o.role === "scorekeeper" && list.length >= 2) {
      problems.push(`Court ${court} already has 2 scorekeepers, so ${o.bkmsId} (row ${o.line}) can't go there`);
      return;
    }
    list.push(o.bkmsId);
  };

  for (const o of officials.filter((x) => x.court !== null)) place(o, o.court!);
  for (const o of officials.filter((x) => x.court === null)) {
    const pool = o.role === "referee" ? refs : keepers;
    const open = [...pool.entries()].filter(([, l]) => o.role === "referee" || l.length < 2);
    if (!open.length) {
      problems.push(`Every court already has 2 scorekeepers; ${o.bkmsId} (row ${o.line}) was not placed`);
      continue;
    }
    open.sort((a, b) => a[1].length - b[1].length || a[0] - b[0]);
    place(o, open[0][0]);
  }

  for (let c = 1; c <= courts; c++) {
    if (refs.get(c)!.length < MIN_REFS_PER_COURT) problems.push(`Court ${c} has no referee`);
    if (keepers.get(c)!.length < MIN_KEEPERS_PER_COURT) problems.push(`Court ${c} has no scorekeeper`);
  }

  const assignments: Assignment[] = [];
  for (let c = 1; c <= courts; c++) {
    refs.get(c)!.forEach((id) => assignments.push({ bkmsId: id, court: c, duty: "ref" }));
    keepers.get(c)!.forEach((id, i) => assignments.push({ bkmsId: id, court: c, duty: i === 0 ? "stats" : "clock" }));
  }
  return { assignments, problems };
}

/**
 * Pure parsing and validation for the BKMS member and team imports.
 * No file or network access here, so it can be unit tested.
 */
import { MEMBER_ROLES, normalizeBkmsId, type MemberRole } from "../../src/lib/auth";
import { CLOTHING_SIZES, normalizeSize } from "../../src/lib/sizes";

export type RawRow = Record<string, unknown>;
export type RowError = { line: number; message: string };

export const MIN_PASSWORD_LENGTH = 6;

/** "First Name" / "first_name" / " FIRST-NAME " / "Player 1 (BKMS ID)" -> snake case */
export function normalizeHeader(h: unknown): string {
  return String(h ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Cell values from Excel can be numbers, rich text objects, formulas or null. */
export function cellText(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "object") {
    const o = v as { text?: unknown; result?: unknown; richText?: { text: string }[] };
    if (Array.isArray(o.richText)) return o.richText.map((r) => r.text).join("").trim();
    if (o.text != null) return String(o.text).trim();
    if (o.result != null) return String(o.result).trim();
  }
  return String(v).trim();
}

export type MemberRow = {
  line: number;
  bkmsId: string;
  firstName: string;
  lastName: string;
  center: string;
  role: MemberRole;
  password: string | null;
  /** Smruti bhet clothing size from registration (required). */
  shirtSize: string;
};

/** Role spellings people actually type in the sheet. */
const ROLE_ALIASES: Record<string, MemberRole> = {
  player: "player",
  ref: "referee",
  referee: "referee",
  scorekeeper: "scorekeeper",
  score_keeper: "scorekeeper",
  scorer: "scorekeeper",
  admin: "admin",
};

export function parseRole(text: string): MemberRole | null {
  const key = normalizeHeader(text);
  if (!key) return "player";
  return ROLE_ALIASES[key] ?? null;
}

const SIZE_HEADERS = ["size", "clothing_size", "shirt_size", "t_shirt_size", "tshirt_size", "shirt"];

function firstCell(raw: RawRow, headers: string[]): string {
  for (const h of headers) {
    const text = cellText(raw[h]);
    if (text) return text;
  }
  return "";
}

/**
 * Validates member rows. `line` is the spreadsheet row number (header = 1).
 * Players may leave the password blank and get the shared player password at
 * import time. Staff (anyone not a player) need their own password, unless
 * `sharedStaffPassword` is on, in which case blank staff passwords get the
 * shared staff password instead.
 */
export function parseMembers(
  rows: RawRow[],
  opts: { sharedStaffPassword?: boolean } = {},
): { members: MemberRow[]; errors: RowError[] } {
  const members: MemberRow[] = [];
  const errors: RowError[] = [];
  const seen = new Map<string, number>();

  rows.forEach((raw, i) => {
    const line = i + 2;
    const get = (k: string) => cellText(raw[k]);
    if (Object.values(raw).every((v) => cellText(v) === "")) return; // blank line

    const bkmsId = normalizeBkmsId(get("bkms_id"));
    const firstName = get("first_name");
    const lastName = get("last_name");
    const center = get("center");
    const roleText = get("role");
    const parsedRole = parseRole(roleText);
    const password = get("password") || null;
    const sizeText = firstCell(raw, SIZE_HEADERS);
    const shirtSize = normalizeSize(sizeText);

    const problems: string[] = [];
    if (!bkmsId) problems.push("bkms_id is missing or has characters other than letters and numbers");
    if (!firstName) problems.push("first_name is missing");
    if (!lastName) problems.push("last_name is missing");
    if (!sizeText) problems.push("size is missing (every person gets a smruti bhet)");
    else if (!shirtSize) problems.push(`size "${sizeText}" must be one of ${CLOTHING_SIZES.join(", ")}`);
    if (!parsedRole) {
      problems.push(`role "${roleText}" must be one of ${MEMBER_ROLES.join(", ")} (or "ref")`);
    }
    const role = parsedRole ?? "player";
    if (password && password.length < MIN_PASSWORD_LENGTH) {
      problems.push(`password must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }
    if (!password && parsedRole && role !== "player" && !opts.sharedStaffPassword) {
      problems.push(`${role}s need their own password (or set STAFF_PASSWORD to give staff a shared one)`);
    }
    if (bkmsId && seen.has(bkmsId)) {
      problems.push(`bkms_id ${bkmsId} is also on row ${seen.get(bkmsId)}`);
    }

    if (problems.length) {
      errors.push({ line, message: problems.join("; ") });
      return;
    }
    seen.set(bkmsId!, line);
    members.push({ line, bkmsId: bkmsId!, firstName, lastName, center, role, password, shirtSize: shirtSize! });
  });

  return { members, errors };
}

/** `number` is the organizers' team number (1..N); teams are matched by it, the name is only for display. */
export type TeamRow = { line: number; number: number; name: string; center: string; bkmsIds: string[] };

export const PLAYER_COLUMNS = ["player1", "player2", "player3", "player4"];

/**
 * Header spellings accepted for player N's BKMS ID. Sheets often carry the
 * player's name too ("Player 1 Name"); those columns are ignored, because
 * players are matched only by BKMS ID.
 */
function playerIdHeaders(n: number): string[] {
  return [`player${n}`, `player_${n}`].flatMap((p) => [p, `${p}_bkms_id`, `${p}_bkms`, `${p}_id`]);
}

function playerCell(raw: RawRow, n: number): string {
  for (const h of playerIdHeaders(n)) {
    const text = cellText(raw[h]);
    if (text) return text;
  }
  return "";
}
/** Key that carries a folded team's first spreadsheet row through parseTeams. */
const LINE = "__line";

/**
 * The teams template lists each team once on the left with 4 player rows
 * beside it (Player, First Name, Last Name, BKMS ID). Spotted by a plain
 * BKMS ID column and no Player 1..4 columns.
 */
export function isStackedTeamSheet(rows: RawRow[]): boolean {
  const keys = new Set(rows.flatMap((r) => Object.keys(r)));
  const idKey = ["bkms_id", "player_bkms_id"].some((k) => keys.has(k));
  const wide = [...keys].some((k) => /^player_?1(_|$)/.test(k));
  return idKey && !wide;
}

/**
 * Turns a stacked teams sheet into one row per team (player1..player4).
 * A row with a team number starts a new team unless it repeats the current
 * one (merged cells can read back on every row); a blank number continues
 * the team above. Prefilled numbers with no name and no players are skipped.
 */
export function foldStackedTeams(rows: RawRow[]): RawRow[] {
  const out: RawRow[] = [];
  let cur: { row: RawRow; number: string; ids: string[] } | null = null;
  const flush = () => {
    if (!cur) return;
    const hasName = cellText(cur.row.team_name) !== "";
    if (hasName || cur.ids.length) {
      cur.ids.forEach((id, i) => (cur!.row[`player${i + 1}`] = id));
      out.push(cur.row);
    }
    cur = null;
  };
  rows.forEach((raw, i) => {
    const number = cellText(raw["team_number"]);
    if (number && (!cur || number !== cur.number)) {
      flush();
      cur = { row: { [LINE]: i + 2, team_number: number, team_name: "", team_center: "" }, number, ids: [] };
    }
    if (!cur) {
      // Player details above the first team number: keep them so the error shows.
      cur = { row: { [LINE]: i + 2, team_number: "", team_name: "", team_center: "" }, number: "", ids: [] };
    }
    const name = cellText(raw["team_name"]);
    const center = firstCell(raw, ["team_center", "center"]);
    if (name && !cellText(cur.row.team_name)) cur.row.team_name = name;
    if (center && !cellText(cur.row.team_center)) cur.row.team_center = center;
    const id = firstCell(raw, ["bkms_id", "player_bkms_id"]);
    if (id) cur.ids.push(id);
  });
  flush();
  return out;
}

export const MIN_TEAM_SIZE = 3;
export const MAX_TEAM_SIZE = 4;

/**
 * Validates team rows. Pass `knownBkmsIds` (members already in the database)
 * to also reject unknown players; leave it out to check only the file itself.
 */
export function parseTeams(
  input: RawRow[],
  knownBkmsIds?: Set<string>,
): { teams: TeamRow[]; errors: RowError[] } {
  const rows = isStackedTeamSheet(input) ? foldStackedTeams(input) : input;
  const teams: TeamRow[] = [];
  const errors: RowError[] = [];
  const playerLine = new Map<string, number>();
  const nameLine = new Map<string, number>();
  const numberLine = new Map<number, number>();

  rows.forEach((raw, i) => {
    const line = typeof raw[LINE] === "number" ? (raw[LINE] as number) : i + 2;
    if (Object.entries(raw).every(([k, v]) => k === LINE || cellText(v) === "")) return;

    const name = cellText(raw["team_name"]);
    const rawNumber = cellText(raw["team_number"]);
    const number = Number(rawNumber);
    const center = firstCell(raw, ["team_center", "center"]);
    const problems: string[] = [];
    const ids: string[] = [];

    if (!rawNumber) problems.push("team_number is missing");
    else if (!Number.isInteger(number) || number < 1) problems.push(`team_number "${rawNumber}" must be a whole number from 1 up`);
    else if (numberLine.has(number)) problems.push(`team number ${number} is also on row ${numberLine.get(number)}`);
    if (!name) problems.push("team_name is missing");
    const key = name.toLowerCase();
    if (name && nameLine.has(key)) problems.push(`team "${name}" is also on row ${nameLine.get(key)}`);

    for (const [i, col] of PLAYER_COLUMNS.entries()) {
      const text = playerCell(raw, i + 1);
      if (!text) continue;
      const id = normalizeBkmsId(text);
      if (!id) {
        problems.push(`${col} "${text}" is not a valid BKMS ID`);
        continue;
      }
      if (ids.includes(id)) {
        problems.push(`${id} is listed twice on this team`);
        continue;
      }
      if (playerLine.has(id)) {
        problems.push(`${id} is already on the team on row ${playerLine.get(id)}`);
        continue;
      }
      if (knownBkmsIds && !knownBkmsIds.has(id)) {
        problems.push(`${id} is not an imported member`);
        continue;
      }
      ids.push(id);
    }
    if (ids.length < MIN_TEAM_SIZE && !problems.length) {
      problems.push(`a team needs at least ${MIN_TEAM_SIZE} players (found ${ids.length})`);
    }

    if (problems.length) {
      errors.push({ line, message: problems.join("; ") });
      return;
    }
    nameLine.set(key, line);
    numberLine.set(number, line);
    ids.forEach((id) => playerLine.set(id, line));
    teams.push({ line, number, name, center, bkmsIds: ids });
  });

  return { teams, errors };
}

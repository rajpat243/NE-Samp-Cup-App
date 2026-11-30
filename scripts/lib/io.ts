/**
 * File, env and Supabase helpers shared by the import scripts.
 * Run locally by an admin; never in CI.
 */
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import ExcelJS from "exceljs";
import { existsSync } from "node:fs";
import path from "node:path";
import { normalizeHeader, type RawRow } from "./rows";

export function parseArgs(argv: string[]) {
  const flags = new Set(argv.filter((a) => a.startsWith("--")));
  const file = argv.find((a) => !a.startsWith("--"));
  return { file, flags };
}

/** Loads .env.local (from `vercel env pull .env.local`) without overriding real env vars. */
export function loadEnvLocal() {
  const file = path.resolve(process.cwd(), ".env.local");
  if (!existsSync(file)) return;
  try {
    process.loadEnvFile(file);
  } catch (e) {
    console.warn(`Could not read .env.local: ${(e as Error).message}`);
  }
}

export function adminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    fail(
      "SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_URL are required.\n" +
        "Run `vercel env pull .env.local` in the project folder first.",
    );
  }
  return createClient(url!, key!, { auth: { autoRefreshToken: false, persistSession: false } });
}

/** Reads the first sheet of an .xlsx or a .csv into rows keyed by normalized header. */
export async function readRows(file: string): Promise<RawRow[]> {
  if (!existsSync(file)) fail(`File not found: ${file}`);
  const wb = new ExcelJS.Workbook();
  const ext = path.extname(file).toLowerCase();
  let sheet: ExcelJS.Worksheet | undefined;
  if (ext === ".csv") {
    // Keep every value as text so IDs like 000123 keep their leading zeros.
    sheet = await wb.csv.readFile(file, { map: (value: unknown) => value });
  } else if (ext === ".xlsx") {
    await wb.xlsx.readFile(file);
    sheet = wb.worksheets[0];
  } else {
    fail("Use an .xlsx or .csv file.");
  }
  if (!sheet || sheet.rowCount < 1) fail("The file has no rows.");

  const headerRow = sheet!.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = normalizeHeader(cell.value);
  });

  const rows: RawRow[] = [];
  for (let r = 2; r <= sheet!.rowCount; r++) {
    const row = sheet!.getRow(r);
    const obj: RawRow = {};
    headers.forEach((h, col) => {
      if (h) obj[h] = row.getCell(col).value;
    });
    rows.push(obj);
  }
  return rows;
}

/** All auth users keyed by lowercase email (pages through the admin API). */
export async function listAuthUsers(supabase: SupabaseClient): Promise<Map<string, User>> {
  const byEmail = new Map<string, User>();
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) fail(`Could not list users: ${error.message}`);
    for (const u of data.users) if (u.email) byEmail.set(u.email.toLowerCase(), u);
    if (data.users.length < 1000) break;
  }
  return byEmail;
}

/** Reads every row of a table, 1000 at a time. */
export async function selectAll<T>(supabase: SupabaseClient, table: string, columns: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns).range(from, from + 999);
    if (error) fail(`Could not read ${table}: ${error.message}`);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export function fail(message: string): never {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}

export function printRowErrors(errors: { line: number; message: string }[]) {
  console.error(`\n✖ ${errors.length} row${errors.length === 1 ? "" : "s"} need fixing (nothing was imported):`);
  for (const e of errors) console.error(`  row ${e.line}: ${e.message}`);
}

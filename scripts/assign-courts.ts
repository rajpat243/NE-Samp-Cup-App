/**
 * Puts referees and scorekeepers on courts for the day.
 *
 *   npm run assign:courts -- data/officials.xlsx --courts 6 [--dry-run]
 *
 * Use the same file you ran through import:members (columns bkms_id, ...,
 * role, password, plus an optional `court`). Rows with a court keep it;
 * blank courts are filled evenly. Each court gets up to 2 scorekeepers
 * (stats, then clock) and any number of referees.
 *
 * Rule: every court needs at least 1 referee and 1 scorekeeper. If the file
 * can't meet that, nothing is written. A lone scorekeeper runs both stats and
 * the clock. Courts "Court 1".."Court N" are created if missing. The file is
 * the full crew for those courts: anyone else on them is taken off.
 */
import { adminClient, fail, loadEnvLocal, parseArgs, printRowErrors, readRows, selectAll } from "./lib/io";
import { assignCourts, parseOfficials } from "./lib/officials";

type Profile = { id: string; bkms_id: string; role: string };
type Court = { id: number; name: string };

async function main() {
  const argv = process.argv.slice(2);
  const courtsIdx = argv.indexOf("--courts");
  const courts = courtsIdx >= 0 ? Number(argv[courtsIdx + 1]) : NaN;
  const rest = courtsIdx >= 0 ? argv.filter((_, i) => i !== courtsIdx && i !== courtsIdx + 1) : argv;
  const { file, flags } = parseArgs(rest);
  const dryRun = flags.has("--dry-run");
  if (!file || !Number.isInteger(courts) || courts < 1) {
    fail("Usage: npm run assign:courts -- <officials.xlsx|.csv> --courts 6 [--dry-run]");
  }

  loadEnvLocal();
  const { officials, errors } = parseOfficials(await readRows(file!), courts);
  if (errors.length) {
    printRowErrors(errors);
    process.exit(1);
  }
  if (!officials.length) fail("No referee or scorekeeper rows found in the file.");

  const supabase = adminClient();
  const profiles = new Map((await selectAll<Profile>(supabase, "profiles", "id, bkms_id, role")).map((p) => [p.bkms_id, p]));
  const missing = officials.filter((o) => !profiles.has(o.bkmsId));
  if (missing.length) {
    fail(
      `These officials have no account yet. Run import:members on this file first:\n` +
        missing.map((o) => `  row ${o.line}: ${o.bkmsId}`).join("\n"),
    );
  }
  const wrongRole = officials.filter((o) => profiles.get(o.bkmsId)!.role !== o.role && profiles.get(o.bkmsId)!.role !== "admin");
  if (wrongRole.length) {
    fail(
      `Their role in the app doesn't match the file. Run import:members on this file first:\n` +
        wrongRole.map((o) => `  row ${o.line}: ${o.bkmsId} is ${profiles.get(o.bkmsId)!.role}, file says ${o.role}`).join("\n"),
    );
  }

  const { assignments, problems } = assignCourts(officials, courts);
  if (problems.length) {
    console.error("Can't assign courts. Nothing was written:");
    problems.forEach((p) => console.error(`  ${p}`));
    process.exit(1);
  }

  // Make sure Court 1..N exist (matched by name).
  const existing = new Map((await selectAll<Court>(supabase, "courts", "id, name")).map((c) => [c.name.toLowerCase(), c]));
  const courtId = new Map<number, number>();
  for (let n = 1; n <= courts; n++) {
    const name = `Court ${n}`;
    let c = existing.get(name.toLowerCase());
    if (!c && !dryRun) {
      const { data, error } = await supabase.from("courts").insert({ name }).select("id, name").single();
      if (error || !data) fail(`Could not create ${name}: ${error?.message}`);
      c = data as Court;
    }
    if (c) courtId.set(n, c.id);
  }

  console.log(`\n${dryRun ? "Dry run (nothing written)" : "Courts assigned"}:`);
  for (let n = 1; n <= courts; n++) {
    const here = assignments.filter((a) => a.court === n);
    const label = (d: string) => here.filter((a) => a.duty === d).map((a) => a.bkmsId).join(", ") || "none";
    console.log(`  Court ${n}: refs ${label("ref")} | stats ${label("stats")} | clock ${label("clock")}`);
  }
  if (dryRun) return;

  // The file is the full crew list for Courts 1..N: clear those courts, and pull
  // these people off any other court they were on.
  const ids = assignments.map((a) => profiles.get(a.bkmsId)!.id);
  const courtIds = [...courtId.values()];
  const clearCourts = await supabase.from("court_officials").delete().in("court_id", courtIds);
  if (clearCourts.error) fail(`Could not clear old assignments: ${clearCourts.error.message}`);
  const clearPeople = await supabase.from("court_officials").delete().in("profile_id", ids);
  if (clearPeople.error) fail(`Could not clear old assignments: ${clearPeople.error.message}`);
  const { error } = await supabase.from("court_officials").insert(
    assignments.map((a) => ({ court_id: courtId.get(a.court)!, profile_id: profiles.get(a.bkmsId)!.id, duty: a.duty })),
  );
  if (error) fail(`Could not save assignments: ${error.message}`);
}

main().catch((e) => fail((e as Error).message));

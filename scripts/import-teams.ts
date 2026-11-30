/**
 * Imports teams. Run after import-members.
 *
 *   npm run import:teams -- data/teams.xlsx [--dry-run]
 *
 * Columns: team_name, center, player1, player2, player3, player4 (BKMS IDs;
 * player4 optional). The file is the source of truth for the teams it lists:
 * their rosters are replaced, and a listed player who was on another team is
 * moved. Teams not in the file are left alone.
 */
import { adminClient, fail, loadEnvLocal, parseArgs, printRowErrors, readRows, selectAll } from "./lib/io";
import { parseTeams } from "./lib/rows";

type ProfileRow = { id: string; bkms_id: string };
type TeamDbRow = { id: string; name: string; center: string };
type MemberDbRow = { team_id: string; profile_id: string };

async function main() {
  const { file, flags } = parseArgs(process.argv.slice(2));
  const dryRun = flags.has("--dry-run");
  if (!file) fail("Usage: npm run import:teams -- <teams.xlsx|.csv> [--dry-run]");

  loadEnvLocal();
  const supabase = adminClient();
  const rows = await readRows(file!);

  const profiles = await selectAll<ProfileRow>(supabase, "profiles", "id, bkms_id");
  const idByBkms = new Map(profiles.map((p) => [p.bkms_id, p.id]));
  const { teams, errors } = parseTeams(rows, new Set(idByBkms.keys()));
  if (errors.length) {
    printRowErrors(errors);
    process.exit(1);
  }
  if (!teams.length) fail("No teams found in the file.");

  const existingTeams = new Map(
    (await selectAll<TeamDbRow>(supabase, "teams", "id, name, center")).map((t) => [t.name.toLowerCase(), t]),
  );
  const memberships = await selectAll<MemberDbRow>(supabase, "team_members", "team_id, profile_id");
  const teamOf = new Map(memberships.map((m) => [m.profile_id, m.team_id]));
  const teamNameById = new Map([...existingTeams.values()].map((t) => [t.id, t.name]));

  let created = 0;
  let updated = 0;
  let unchanged = 0;
  let moved = 0;
  const moves: string[] = [];

  for (const t of teams) {
    const existing = existingTeams.get(t.name.toLowerCase());
    const profileIds = t.bkmsIds.map((b) => idByBkms.get(b)!);

    for (const [i, pid] of profileIds.entries()) {
      const current = teamOf.get(pid);
      if (current && current !== existing?.id) {
        moved++;
        moves.push(`${t.bkmsIds[i]}: ${teamNameById.get(current) ?? "another team"} → ${t.name}`);
      }
    }

    if (existing) {
      const roster = [...teamOf.entries()].filter(([, team]) => team === existing.id).map(([pid]) => pid);
      const sameRoster = roster.length === profileIds.length && profileIds.every((pid) => roster.includes(pid));
      if (sameRoster && existing.center === t.center) {
        unchanged++;
        continue;
      }
      updated++;
    } else created++;
    if (dryRun) continue;

    let teamId = existing?.id;
    if (!existing) {
      const { data, error } = await supabase.from("teams").insert({ name: t.name, center: t.center }).select("id").single();
      if (error || !data) fail(`Could not create team "${t.name}" (row ${t.line}): ${error?.message}`);
      teamId = data.id as string;
    } else if (existing.center !== t.center) {
      const { error } = await supabase.from("teams").update({ center: t.center }).eq("id", existing.id);
      if (error) fail(`Could not update team "${t.name}": ${error.message}`);
    }

    // Replace the roster: clear this team and pull the listed players off any other team.
    const clearTeam = await supabase.from("team_members").delete().eq("team_id", teamId!);
    if (clearTeam.error) fail(`Could not update roster for "${t.name}": ${clearTeam.error.message}`);
    const clearPlayers = await supabase.from("team_members").delete().in("profile_id", profileIds);
    if (clearPlayers.error) fail(`Could not move players to "${t.name}": ${clearPlayers.error.message}`);
    const { error } = await supabase
      .from("team_members")
      .insert(profileIds.map((profile_id) => ({ team_id: teamId!, profile_id })));
    if (error) fail(`Could not save roster for "${t.name}" (row ${t.line}): ${error.message}`);
    profileIds.forEach((pid) => teamOf.set(pid, teamId!));
  }

  console.log(`\n${dryRun ? "Dry run (nothing written)" : "Import finished"}: ${teams.length} teams`);
  console.log(`  ${dryRun ? "would create" : "created"}: ${created}`);
  console.log(`  ${dryRun ? "would update" : "updated"}: ${updated}`);
  console.log(`  unchanged: ${unchanged}`);
  console.log(`  players ${dryRun ? "that would move" : "moved"} from another team: ${moved}`);
  moves.forEach((m) => console.log(`    ${m}`));
}

main().catch((e) => fail((e as Error).message));

/**
 * Removes the fake test event created by `npm run seed:test`.
 *
 *   npm run reset:test -- --yes [--include-legacy] [--dry-run]
 *
 * Deletes the test teams' games (and their stats), the 30 test teams, the
 * test officials' court assignments, the "Test event" announcement, and the
 * accounts for BKMS 770001-770120 and 780001-780024. --include-legacy also
 * removes the older hand made test accounts (9900xx, 9000xx, 9100xx).
 * Admin accounts are never touched, whatever their BKMS ID.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, fail, loadEnvLocal, parseArgs, selectAll } from "./lib/io";
import {
  buildPlayersAndTeams,
  TEST_ANNOUNCEMENT_TITLE,
  TEST_OFFICIAL_COUNT,
  TEST_OFFICIAL_FIRST_ID,
  TEST_PLAYER_COUNT,
  TEST_PLAYER_FIRST_ID,
} from "./lib/test-event";

type Profile = { id: string; bkms_id: string; role: string };
type Team = { id: string; name: string };

function inRange(id: string, first: number, count: number) {
  const n = Number(id);
  return Number.isInteger(n) && n >= first && n < first + count;
}

async function ok(p: PromiseLike<{ error: { message: string } | null }>, what: string) {
  const { error } = await p;
  if (error) fail(`${what}: ${error.message}`);
}

async function main() {
  const { flags } = parseArgs(process.argv.slice(2));
  const dryRun = flags.has("--dry-run");
  const legacy = flags.has("--include-legacy");
  if (!flags.has("--yes") && !dryRun) fail("This deletes the test event. Rerun with --yes (or --dry-run to preview).");
  loadEnvLocal();
  const sb: SupabaseClient = adminClient();

  const testTeamNames = new Set(buildPlayersAndTeams().teams.map((t) => t.name));
  if (legacy) ["Test Team A", "Test Team B"].forEach((n) => testTeamNames.add(n));
  const teams = (await selectAll<Team>(sb, "teams", "id, name")).filter((t) => testTeamNames.has(t.name));
  const teamIds = teams.map((t) => t.id);

  const profiles = (await selectAll<Profile>(sb, "profiles", "id, bkms_id, role")).filter(
    (p) =>
      p.role !== "admin" &&
      (inRange(p.bkms_id, TEST_PLAYER_FIRST_ID, TEST_PLAYER_COUNT) ||
        inRange(p.bkms_id, TEST_OFFICIAL_FIRST_ID, TEST_OFFICIAL_COUNT) ||
        (legacy && /^(9900|9000|9100)\d{2}$/.test(p.bkms_id))),
  );
  const ids = profiles.map((p) => p.id);

  console.log(`${dryRun ? "Would remove" : "Removing"}: ${teams.length} teams and their games, ${profiles.length} accounts.`);
  if (dryRun) return;

  if (teamIds.length) {
    const list = teamIds.join(",");
    await ok(sb.from("games").delete().or(`home_team_id.in.(${list}),away_team_id.in.(${list})`), "delete games");
    // Later playoff rounds have no teams yet (TBD v TBD), so the delete above
    // misses them. If no playoff game has a team left, the bracket was all
    // test teams: drop the empty shell too, or Generate bracket stays hidden.
    const { count } = await sb
      .from("games")
      .select("id", { count: "exact", head: true })
      .eq("phase", "playoff")
      .or("home_team_id.not.is.null,away_team_id.not.is.null");
    if (!count) await ok(sb.from("games").delete().eq("phase", "playoff"), "delete empty bracket");
  }
  if (ids.length) {
    // Anything that still points at these people (e.g. stats in other games) goes too.
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      await ok(sb.from("stat_events").delete().in("player_id", chunk), "delete stats");
      await ok(sb.from("stat_events").update({ created_by: null }).in("created_by", chunk), "detach stats");
      await ok(sb.from("stat_events").update({ voided_by: null }).in("voided_by", chunk), "detach stats");
      await ok(sb.from("games").update({ finalized_by: null }).in("finalized_by", chunk), "detach games");
      await ok(sb.from("activity_log").update({ actor: null }).in("actor", chunk), "detach log");
      await ok(sb.from("announcements").update({ created_by: null }).in("created_by", chunk), "detach announcements");
      await ok(sb.from("content").update({ updated_by: null }).in("updated_by", chunk), "detach content");
    }
  }
  if (teamIds.length) await ok(sb.from("teams").delete().in("id", teamIds), "delete teams");
  await ok(sb.from("announcements").delete().eq("title", TEST_ANNOUNCEMENT_TITLE), "delete announcement");

  let removed = 0;
  for (let i = 0; i < profiles.length; i += 8) {
    await Promise.all(
      profiles.slice(i, i + 8).map(async (p) => {
        // Deleting the sign in account removes the profile, roster spot and court spot with it.
        const { error } = await sb.auth.admin.deleteUser(p.id);
        if (error) fail(`delete account ${p.bkms_id}: ${error.message}`);
        removed++;
      }),
    );
  }
  console.log(`Removed ${teams.length} teams and ${removed} accounts.`);
}

main().catch((e) => fail((e as Error).message));

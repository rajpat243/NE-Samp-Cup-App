/**
 * Loads a full size FAKE test event so every screen has something to show.
 *
 *   TEST_PLAYER_PASSWORD='...' TEST_OFFICIAL_PASSWORD='...' npm run seed:test [-- --dry-run] [-- --replace]
 *
 * Creates (or updates) 120 players (BKMS 770001-770120) on 30 teams of 4,
 * 24 officials (780001-780024: 12 referees, 12 scorekeepers) with 2 refs and
 * 2 scorekeepers on each of Court 1-6, a 60 game regular season starting
 * Jan 18 2027 10:30 AM Eastern, the first 12 games played out as finals, the
 * next 6 live (one in score review), and one announcement. Live clocks are
 * left paused so they still read sensibly later; --run-clocks starts them and
 * puts one game in a timeout (good for a quick demo, stale after a few minutes).
 *
 * --now anchors the day to the current time instead of Jan 18: the 6 live
 * games started a few minutes ago, the next slot starts in about 4 minutes
 * (so the TV shows "starting soon"), all live clocks run, and the lunch
 * window is set to the next couple of hours so teams get lunch suggestions.
 *
 * Never touches admin accounts. Removes "Test Team A" and "Test Team B".
 * Refuses to run when the test teams already have games, unless --replace,
 * which deletes the test teams' games first. Undo with `npm run reset:test`.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { bkmsEmail } from "../src/lib/auth";
import { generateRegularSeason } from "../src/lib/tournament/schedule";
import { PHASE_MS } from "../src/lib/tournament/clock";
import { adminClient, fail, listAuthUsers, loadEnvLocal, parseArgs, selectAll } from "./lib/io";
import { assignCourts, type OfficialRow } from "./lib/officials";
import { MIN_PASSWORD_LENGTH } from "./lib/rows";
import {
  buildOfficials,
  buildPlayersAndTeams,
  rng,
  simulateGame,
  TEST_ANNOUNCEMENT_TITLE,
  TEST_COURTS,
  type FakePerson,
} from "./lib/test-event";

type Profile = { id: string; bkms_id: string; role: string };
type Team = { id: string; name: string };
type Court = { id: number; name: string };
type GameRow = { id: string; slot_start: string; court_id: number; home_team_id: string; away_team_id: string };

const EVENT_START = new Date("2027-01-18T15:30:00Z"); // 10:30 AM Eastern (EST, UTC-5)
const SLOT_MINUTES = 20;

async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

function check<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) fail(`${what}: ${res.error.message}`);
  return res.data as T;
}

async function upsertPeople(sb: SupabaseClient, people: FakePerson[], passwordFor: (p: FakePerson) => string, dryRun: boolean) {
  const profiles = new Map((await selectAll<Profile>(sb, "profiles", "id, bkms_id, role")).map((p) => [p.bkms_id, p]));
  const admins = people.filter((p) => profiles.get(p.bkmsId)?.role === "admin");
  if (admins.length) fail(`These test BKMS IDs belong to admins, refusing: ${admins.map((a) => a.bkmsId).join(", ")}`);
  const authUsers = await listAuthUsers(sb);
  let created = 0;
  let updated = 0;
  await inBatches(people, 8, async (p) => {
    const fields = { bkms_id: p.bkmsId, first_name: p.firstName, last_name: p.lastName, center: p.center, role: p.role };
    const existing = profiles.get(p.bkmsId);
    if (existing) {
      updated++;
      if (!dryRun) check(await sb.from("profiles").update(fields).eq("id", existing.id), `update ${p.bkmsId}`);
      return;
    }
    created++;
    if (dryRun) return;
    let userId = authUsers.get(bkmsEmail(p.bkmsId))?.id;
    if (!userId) {
      const { data, error } = await sb.auth.admin.createUser({
        email: bkmsEmail(p.bkmsId),
        password: passwordFor(p),
        email_confirm: true,
        user_metadata: { bkms_id: p.bkmsId, test_event: true },
      });
      if (error || !data.user) fail(`create ${p.bkmsId}: ${error?.message}`);
      userId = data.user.id;
    }
    check(await sb.from("profiles").upsert({ id: userId, ...fields }), `profile ${p.bkmsId}`);
  });
  return { created, updated };
}

async function main() {
  const { flags } = parseArgs(process.argv.slice(2));
  const dryRun = flags.has("--dry-run");
  const replace = flags.has("--replace");
  // Live games are left paused unless --run-clocks, so they still show real
  // times when someone opens the app hours later (and press Start themselves).
  const startNow = flags.has("--now");
  const runClocks = startNow || flags.has("--run-clocks");
  // With --now, the third slot (the live one) began 16 minutes ago, so the
  // fourth starts in 4 minutes.
  const MIN = 60_000;
  const START = startNow
    ? new Date(Math.floor(Date.now() / MIN) * MIN - (2 * SLOT_MINUTES + 16) * MIN)
    : EVENT_START;
  loadEnvLocal();
  const playerPw = process.env.TEST_PLAYER_PASSWORD ?? "";
  const officialPw = process.env.TEST_OFFICIAL_PASSWORD ?? "";
  if (playerPw.length < MIN_PASSWORD_LENGTH || officialPw.length < MIN_PASSWORD_LENGTH) {
    fail(`Set TEST_PLAYER_PASSWORD and TEST_OFFICIAL_PASSWORD (at least ${MIN_PASSWORD_LENGTH} characters each).`);
  }
  const sb = adminClient();
  const { players, teams } = buildPlayersAndTeams();
  const officials = buildOfficials();

  // ---------- guard: existing games for the test teams ----------
  const allTeams = await selectAll<Team>(sb, "teams", "id, name");
  const testNames = new Set(teams.map((t) => t.name));
  const existingTestTeams = allTeams.filter((t) => testNames.has(t.name));
  if (existingTestTeams.length) {
    const ids = existingTestTeams.map((t) => t.id);
    const games = check(
      await sb.from("games").select("id").or(`home_team_id.in.(${ids.join(",")}),away_team_id.in.(${ids.join(",")})`),
      "read games",
    ) as { id: string }[];
    if (games.length && !replace) fail(`The test teams already have ${games.length} games. Rerun with --replace to rebuild them.`);
    if (games.length && !dryRun) {
      check(await sb.from("games").delete().in("id", games.map((g) => g.id)), "delete old test games");
      console.log(`Removed ${games.length} old test games.`);
      // Empty later playoff rounds (TBD v TBD) survive the delete above.
      const { count } = await sb
        .from("games")
        .select("id", { count: "exact", head: true })
        .eq("phase", "playoff")
        .or("home_team_id.not.is.null,away_team_id.not.is.null");
      if (!count) check(await sb.from("games").delete().eq("phase", "playoff"), "delete empty bracket");
    }
  }

  // ---------- accounts ----------
  const acc = await upsertPeople(sb, [...players, ...officials], (p) => (p.role === "player" ? playerPw : officialPw), dryRun);
  console.log(`${dryRun ? "Would create" : "Created"} ${acc.created} accounts, ${dryRun ? "would update" : "updated"} ${acc.updated}.`);
  if (dryRun) {
    console.log(`Would build ${teams.length} teams, 6 courts with 2 refs + 2 scorekeepers each, ${(teams.length * 4) / 2} games.`);
    return;
  }
  const profiles = new Map((await selectAll<Profile>(sb, "profiles", "id, bkms_id, role")).map((p) => [p.bkms_id, p]));
  const pid = (bkms: string) => profiles.get(bkms)!.id;

  // ---------- teams ----------
  const legacy = allTeams.filter((t) => t.name === "Test Team A" || t.name === "Test Team B");
  if (legacy.length) {
    check(await sb.from("teams").delete().in("id", legacy.map((t) => t.id)), "remove Test Team A/B");
    console.log(`Removed ${legacy.map((t) => t.name).join(" and ")}.`);
  }
  const teamId = new Map(existingTestTeams.map((t) => [t.name, t.id]));
  // Test teams are numbered 1..30 in order, like the organizers' team numbers.
  for (const [i, t] of teams.entries()) {
    const fields = { team_number: i + 1, name: t.name, center: t.center };
    if (!teamId.has(t.name)) {
      const row = check(await sb.from("teams").insert(fields).select("id").single(), `team ${t.name}`) as { id: string };
      teamId.set(t.name, row.id);
    } else {
      check(await sb.from("teams").update(fields).eq("id", teamId.get(t.name)!), `team ${t.name}`);
    }
  }
  const testTeamIds = [...teamId.values()];
  const playerIds = players.map((p) => pid(p.bkmsId));
  check(await sb.from("team_members").delete().in("team_id", testTeamIds), "clear rosters");
  check(await sb.from("team_members").delete().in("profile_id", playerIds), "clear rosters");
  check(
    await sb.from("team_members").insert(teams.flatMap((t) => t.bkmsIds.map((b) => ({ team_id: teamId.get(t.name)!, profile_id: pid(b) })))),
    "save rosters",
  );
  console.log(`${teams.length} teams of 4 saved.`);

  // Smruti bhet sizes, as the delegates sheet would give them (mostly adult sizes).
  const SIZE_MIX = ["M", "L", "L", "XL", "S", "M", "2XL", "YL", "L", "XL", "M", "3XL"];
  check(
    await sb.from("smruti_bhet").upsert(
      [...players, ...officials].map((p, i) => ({ profile_id: pid(p.bkmsId), shirt_size: SIZE_MIX[i % SIZE_MIX.length] })),
      { onConflict: "profile_id" },
    ),
    "save sizes",
  );

  // ---------- courts and crews ----------
  const courts = await selectAll<Court>(sb, "courts", "id, name");
  const courtId = new Map<number, number>();
  for (let n = 1; n <= TEST_COURTS; n++) {
    let c = courts.find((x) => x.name.toLowerCase() === `court ${n}`);
    if (!c) c = check(await sb.from("courts").insert({ name: `Court ${n}` }).select("id, name").single(), `Court ${n}`) as Court;
    courtId.set(n, c.id);
  }
  const rows: OfficialRow[] = officials.map((o, i) => ({ line: i + 2, bkmsId: o.bkmsId, role: o.role as "referee" | "scorekeeper", court: null }));
  const { assignments, problems } = assignCourts(rows, TEST_COURTS);
  if (problems.length) fail(`Court assignment failed: ${problems.join("; ")}`);
  check(await sb.from("court_officials").delete().in("court_id", [...courtId.values()]), "clear crews");
  check(await sb.from("court_officials").delete().in("profile_id", officials.map((o) => pid(o.bkmsId))), "clear crews");
  check(
    await sb.from("court_officials").insert(assignments.map((a) => ({ court_id: courtId.get(a.court)!, profile_id: pid(a.bkmsId), duty: a.duty }))),
    "save crews",
  );
  console.log(`Courts 1-${TEST_COURTS}: 2 refs + 2 scorekeepers each.`);

  // ---------- schedule ----------
  const ordered = teams.map((t) => teamId.get(t.name)!);
  const { games } = generateRegularSeason({ teamIds: ordered, courts: TEST_COURTS, startsAt: START, slotMinutes: SLOT_MINUTES, random: rng(1801) });
  const inserted = check(
    await sb
      .from("games")
      .insert(
        games.map((g) => ({
          phase: "regular",
          round: g.round,
          court_id: courtId.get(g.court + 1)!,
          slot_start: g.startsAt.toISOString(),
          home_team_id: g.homeTeamId,
          away_team_id: g.awayTeamId,
        })),
      )
      .select("id, slot_start, court_id, home_team_id, away_team_id"),
    "publish schedule",
  ) as GameRow[];
  console.log(`${inserted.length} games published (${new Set(inserted.map((g) => g.slot_start)).size} time slots).`);

  // ---------- simulated progress ----------
  const roster = new Map(teams.map((t) => [teamId.get(t.name)!, t.bkmsIds.map(pid)]));
  const slots = [...new Set(inserted.map((g) => g.slot_start))].sort();
  const bySlot = (i: number) => inserted.filter((g) => g.slot_start === slots[i]).sort((a, b) => a.court_id - b.court_id);
  const r = rng(4242);

  const addEvents = async (g: GameRow, periods: number[], final: boolean, progress: number) => {
    const home = roster.get(g.home_team_id)!;
    const away = roster.get(g.away_team_id)!;
    const ev = simulateGame(r, { homeSize: home.length, awaySize: away.length, periods, final, progress });
    check(
      await sb.from("stat_events").insert(
        ev.map((e) => ({
          game_id: g.id,
          team_id: e.side === "home" ? g.home_team_id : g.away_team_id,
          player_id: (e.side === "home" ? home : away)[e.player],
          kind: e.kind,
          value: e.value,
          period: e.period,
        })),
      ),
      "stats",
    );
  };

  for (const g of [...bySlot(0), ...bySlot(1)]) {
    check(await sb.from("games").update({ status: "half2", period: 2 }).eq("id", g.id), "start game");
    await addEvents(g, [1, 2], true, 1);
    const end = new Date(new Date(g.slot_start).getTime() + 18 * 60_000).toISOString();
    check(
      await sb
        .from("games")
        .update({ status: "final", clock_running: false, clock_anchor: null, clock_remaining_ms: 0, finalized_at: end })
        .eq("id", g.id),
      "finalize",
    );
  }

  // Third slot: six games in different live states.
  const now = new Date().toISOString();
  const live: { status: string; period: number; remaining: number; running: boolean; timeout?: boolean; progress: number }[] = [
    { status: "half1", period: 1, remaining: 5 * 60_000 + 12_000, running: true, progress: 0.3 },
    { status: "half2", period: 2, remaining: 3 * 60_000 + 40_000, running: true, progress: 0.75 },
    { status: "half2", period: 2, remaining: 1 * 60_000 + 50_000, running: false, timeout: true, progress: 0.85 },
    { status: "review", period: 2, remaining: 0, running: false, progress: 1 },
    { status: "half1", period: 1, remaining: 6 * 60_000 + 30_000, running: true, progress: 0.15 },
    { status: "half2", period: 2, remaining: 1 * 60_000 + 35_000, running: true, progress: 0.9 },
  ];
  // A demo of the live view wants all six games actually playing.
  if (startNow) live[3] = { status: "half1", period: 1, remaining: 2 * 60_000 + 5_000, running: true, progress: 0.55 };
  for (const [i, g] of bySlot(2).entries()) {
    const s: (typeof live)[number] = { ...live[i % live.length] };
    if (!runClocks) {
      s.running = false;
      s.timeout = false;
    }
    check(await sb.from("games").update({ status: s.status, period: s.period }).eq("id", g.id), "live game");
    await addEvents(g, s.period === 1 ? [1] : [1, 2], s.status === "review", s.progress);
    check(
      await sb
        .from("games")
        .update({
          clock_running: s.running,
          clock_anchor: s.running ? now : null,
          clock_remaining_ms: Math.min(s.remaining, PHASE_MS[s.status as "half1"] ?? s.remaining),
          home_timeouts_used: s.timeout ? 1 : 0,
          ...(s.timeout ? { timeout_team_id: g.home_team_id, timeout_started_at: now } : {}),
        })
        .eq("id", g.id),
      "live clock",
    );
  }
  console.log(`Played out ${bySlot(0).length + bySlot(1).length} finals; ${bySlot(2).length} games live.`);

  // ---------- lunch window ----------
  if (startNow) {
    const lunchStart = new Date(Math.ceil((Date.now() + 30 * MIN) / (5 * MIN)) * 5 * MIN);
    const lunchEnd = new Date(lunchStart.getTime() + 120 * MIN);
    check(
      await sb
        .from("app_settings")
        .update({ lunch_start: lunchStart.toISOString(), lunch_end: lunchEnd.toISOString(), updated_at: new Date().toISOString() })
        .eq("id", true),
      "lunch window",
    );
    console.log(`Lunch window ${lunchStart.toISOString()} to ${lunchEnd.toISOString()}.`);
  }

  // ---------- announcement ----------
  const existingAnn = check(await sb.from("announcements").select("id").eq("title", TEST_ANNOUNCEMENT_TITLE), "announcements") as unknown[];
  if (!existingAnn.length) {
    check(
      await sb.from("announcements").insert({
        title: TEST_ANNOUNCEMENT_TITLE,
        body: "This is sample data for testing. Scores, teams and players are made up and will be cleared before the tournament.",
      }),
      "announcement",
    );
  }

  const crew = (n: number) => assignments.filter((a) => a.court === n);
  console.log("\nTest logins:");
  console.log(`  Player:      ${players[0].bkmsId} (${players[0].firstName} ${players[0].lastName}, ${teams[0].name})`);
  console.log(`  Court 1 refs:        ${crew(1).filter((a) => a.duty === "ref").map((a) => a.bkmsId).join(", ")}`);
  console.log(`  Court 1 stats/clock: ${crew(1).find((a) => a.duty === "stats")?.bkmsId} / ${crew(1).find((a) => a.duty === "clock")?.bkmsId}`);
}

main().catch((e) => fail((e as Error).message));

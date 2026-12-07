"use server";

import { refresh } from "next/cache";
import { MEMBER_ROLES, type MemberRole } from "@/lib/auth";
import {
  AdminError,
  CONTENT_KEYS,
  fullName,
  loadCourtOfficials,
  loadCourts,
  loadGames,
  loadMembers,
  loadTeams,
  requireAdmin,
  type ContentKey,
} from "@/lib/data/admin";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { computeStandings } from "@/lib/tournament/standings";
import { planBracket, syncBracket, type PlayoffRow } from "./_lib/bracket";
import { crewGaps } from "./_lib/crew";
import { toGameRows, type PreviewGame } from "./_lib/publish";
import { easternToUtc } from "./_lib/time";

export type ActionResult = { ok: boolean; message: string };

async function run(fn: () => Promise<string>): Promise<ActionResult> {
  try {
    const message = await fn();
    refresh();
    return { ok: true, message };
  } catch (e) {
    const message =
      e instanceof AdminError || e instanceof Error ? e.message : "Something went wrong. Please try again.";
    return { ok: false, message };
  }
}

function fail(message: string): never {
  throw new AdminError(message);
}

function ok<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) fail(`${what}: ${res.error.message}`);
  return res.data;
}

// ---------- members ----------

export async function setMemberRole(profileId: string, role: MemberRole): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    if (!MEMBER_ROLES.includes(role)) fail("Unknown role.");
    const p = ok(await supabase.rpc("set_member_role", { p_profile: profileId, p_role: role }), "Could not change the role");
    return `${(p as { first_name: string }).first_name} is now ${role === "admin" ? "an admin" : `a ${role}`}.`;
  });
}

// ---------- teams ----------

export async function updateTeam(teamId: string, name: string, center: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const n = name.trim();
    if (!n) fail("Team name can't be empty.");
    ok(await supabase.from("teams").update({ name: n, center: center.trim() }).eq("id", teamId), "Could not save the team");
    return `Saved ${n}.`;
  });
}

async function teamSizes(supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"]) {
  const links = ok(await supabase.from("team_members").select("team_id, profile_id"), "Could not load rosters") as {
    team_id: string;
    profile_id: string;
  }[];
  const size = (t: string) => links.filter((l) => l.team_id === t).length;
  const teamOf = (p: string) => links.find((l) => l.profile_id === p)?.team_id ?? null;
  return { size, teamOf };
}

/** Moves a player onto a team (or off all teams). Keeps every team at 3 or 4. */
export async function movePlayer(profileId: string, toTeamId: string | null): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const { size, teamOf } = await teamSizes(supabase);
    const from = teamOf(profileId);
    if (from === toTeamId) return "No change.";
    if (toTeamId && size(toTeamId) >= 4) fail("That team already has 4 players. Swap instead.");
    if (from && size(from) <= 3) fail("Their current team would drop below 3 players. Swap instead, or add someone first.");
    if (from) ok(await supabase.from("team_members").delete().eq("profile_id", profileId), "Could not move the player");
    if (toTeamId) {
      const ins = await supabase.from("team_members").insert({ team_id: toTeamId, profile_id: profileId });
      if (ins.error) {
        if (from) await supabase.from("team_members").insert({ team_id: from, profile_id: profileId });
        fail(`Could not move the player: ${ins.error.message}`);
      }
    }
    return toTeamId ? "Player moved." : "Player removed from the team.";
  });
}

/** Swaps two players on different teams, so 3 player teams can trade. */
export async function swapPlayers(a: string, b: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const { teamOf } = await teamSizes(supabase);
    const ta = teamOf(a);
    const tb = teamOf(b);
    if (!ta || !tb) fail("Both players need to be on a team to swap.");
    if (ta === tb) fail("They're already on the same team.");
    ok(await supabase.from("team_members").delete().in("profile_id", [a, b]), "Could not swap");
    const ins = await supabase.from("team_members").insert([
      { team_id: tb, profile_id: a },
      { team_id: ta, profile_id: b },
    ]);
    if (ins.error) {
      await supabase.from("team_members").insert([
        { team_id: ta, profile_id: a },
        { team_id: tb, profile_id: b },
      ]);
      fail(`Could not swap: ${ins.error.message}`);
    }
    return "Players swapped.";
  });
}

// ---------- courts and officials ----------

export async function createDefaultCourts(count = 6): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const existing = new Set((await loadCourts(supabase)).map((c) => c.name));
    const rows = Array.from({ length: count }, (_, i) => ({ name: `Court ${i + 1}` })).filter((r) => !existing.has(r.name));
    if (!rows.length) return "Courts already exist.";
    ok(await supabase.from("courts").insert(rows), "Could not create courts");
    return `Added ${rows.length} court${rows.length === 1 ? "" : "s"}.`;
  });
}

export async function addCourt(name: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const n = name.trim();
    if (!n) fail("Give the court a name.");
    ok(await supabase.from("courts").insert({ name: n }), "Could not add the court");
    return `Added ${n}.`;
  });
}

export async function renameCourt(id: number, name: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const n = name.trim();
    if (!n) fail("Give the court a name.");
    ok(await supabase.from("courts").update({ name: n }).eq("id", id), "Could not rename the court");
    return `Renamed to ${n}.`;
  });
}

export async function deleteCourt(id: number): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const { count, error } = await supabase.from("games").select("id", { count: "exact", head: true }).eq("court_id", id);
    if (error) fail(`Could not check games: ${error.message}`);
    if (count) fail(`${count} game${count === 1 ? " is" : "s are"} on this court. Move them first.`);
    ok(await supabase.from("courts").delete().eq("id", id), "Could not delete the court");
    return "Court deleted.";
  });
}

export type CourtCrew = { ref1: string | null; ref2: string | null; stats: string | null; clock: string | null };

/**
 * Replaces a court's crew. Someone already on another court is refused unless
 * `moveFromOtherCourt` is set, in which case they're taken off that court.
 */
export async function setCourtCrew(courtId: number, crew: CourtCrew, moveFromOtherCourt = false): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const picks = [
      { profile_id: crew.ref1, duty: "ref" },
      { profile_id: crew.ref2, duty: "ref" },
      { profile_id: crew.stats, duty: "stats" },
      { profile_id: crew.clock, duty: "clock" },
    ].filter((p): p is { profile_id: string; duty: string } => Boolean(p.profile_id));
    const ids = picks.map((p) => p.profile_id);
    if (new Set(ids).size !== ids.length) fail("The same person is in two spots on this court.");

    const elsewhere = ok(
      await supabase.from("court_officials").select("court_id, profile_id").in("profile_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]).neq("court_id", courtId),
      "Could not check other courts",
    ) as { court_id: number; profile_id: string }[];
    if (elsewhere.length && !moveFromOtherCourt) {
      const { members } = await loadMembers(supabase);
      const courts = await loadCourts(supabase);
      const who = elsewhere
        .map((e) => {
          const m = members.find((x) => x.id === e.profile_id);
          const c = courts.find((x) => x.id === e.court_id);
          return `${m ? fullName(m) : "Someone"} (${c?.name ?? "another court"})`;
        })
        .join(", ");
      fail(`Already on another court: ${who}. Choose "Move them here" to reassign.`);
    }
    if (elsewhere.length) {
      ok(await supabase.from("court_officials").delete().in("profile_id", elsewhere.map((e) => e.profile_id)), "Could not move officials");
    }
    ok(await supabase.from("court_officials").delete().eq("court_id", courtId), "Could not update the crew");
    if (picks.length) {
      ok(
        await supabase.from("court_officials").insert(picks.map((p) => ({ ...p, court_id: courtId }))),
        "Could not save the crew",
      );
    }
    return "Crew saved.";
  });
}

// ---------- schedule ----------

export async function publishSchedule(preview: PreviewGame[], replace: boolean): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const [courts, teams, existing, crew] = await Promise.all([
      loadCourts(supabase),
      loadTeams(supabase),
      loadGames(supabase, "regular"),
      loadCourtOfficials(supabase),
    ]);
    const used = [...new Set(preview.map((g) => courts[g.court]?.id).filter((id): id is number => id !== undefined))];
    const gaps = crewGaps(courts, crew, used);
    if (gaps.length) fail(`Every court needs at least 1 referee and 1 scorekeeper first. ${gaps.join(" ")}`);
    if (existing.length) {
      if (!replace) fail("A schedule is already published. Use Replace schedule to overwrite it.");
      const started = existing.filter((g) => g.status !== "scheduled");
      if (started.length) fail(`${started.length} game${started.length === 1 ? " has" : "s have"} already started. The schedule can't be replaced.`);
    }
    const rows = toGameRows(
      preview,
      courts.map((c) => c.id),
      teams.map((t) => t.id),
    );
    if (existing.length) {
      ok(await supabase.from("games").delete().eq("phase", "regular").eq("status", "scheduled"), "Could not clear the old schedule");
    }
    ok(await supabase.from("games").insert(rows), "Could not publish the schedule");
    return `Published ${rows.length} games.`;
  });
}

// ---------- playoffs ----------

async function rankedTeams(supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"]) {
  const [teams, games] = await Promise.all([loadTeams(supabase), loadGames(supabase, "regular")]);
  const finals = games
    .filter((g) => g.status === "final" && g.home_team_id && g.away_team_id)
    .map((g) => ({ homeTeamId: g.home_team_id!, awayTeamId: g.away_team_id!, homeScore: g.home_score, awayScore: g.away_score }));
  return { standings: computeStandings(teams.map((t) => t.id), finals), unfinished: games.filter((g) => g.status !== "final").length };
}

export async function generatePlayoffs(force = false): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const existing = await loadGames(supabase, "playoff");
    if (existing.length) fail("A bracket already exists. Reset it first.");
    const { standings, unfinished } = await rankedTeams(supabase);
    if (unfinished && !force) fail(`${unfinished} regular season game${unfinished === 1 ? " is" : "s are"} not final yet.`);
    if (standings.length < 2) fail("At least two teams are needed.");
    const rows = planBracket(standings.map((s) => s.teamId), 16).map((r) => ({ ...r, phase: "playoff", round: r.bracket_round }));
    ok(await supabase.from("games").insert(rows), "Could not create the bracket");
    return `Bracket created with ${Math.min(16, standings.length)} teams.`;
  });
}

export async function advancePlayoffs(): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const rows = (await loadGames(supabase, "playoff")) as (PlayoffRow & { id: string })[];
    if (!rows.length) fail("There's no bracket yet.");
    const { updates, conflicts } = syncBracket(rows);
    for (const u of updates) {
      const target = rows.find((r) => r.bracket_round === u.bracket_round && r.bracket_index === u.bracket_index)!;
      ok(
        await supabase
          .from("games")
          .update({ home_team_id: u.home_team_id, away_team_id: u.away_team_id })
          .eq("id", target.id)
          .eq("status", "scheduled"),
        "Could not advance the bracket",
      );
    }
    const msg = updates.length ? `Updated ${updates.length} game${updates.length === 1 ? "" : "s"}.` : "Bracket is up to date.";
    return conflicts.length ? `${msg} ${conflicts.join(" ")}` : msg;
  });
}

/** Puts every real game of a round on the courts in order, filling time slots. */
export async function scheduleRound(round: number, startLocal: string, slotMinutes = 20): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const start = easternToUtc(startLocal);
    const [allCourts, crew] = await Promise.all([loadCourts(supabase), loadCourtOfficials(supabase)]);
    if (!allCourts.length) fail("Create courts first.");
    // Playoff games only go on courts that have at least 1 referee and 1 scorekeeper;
    // a spare court without a crew is skipped instead of blocking the round.
    const courts = allCourts.filter((c) => crewGaps(allCourts, crew, [c.id]).length === 0);
    if (!courts.length) fail("No court has at least 1 referee and 1 scorekeeper yet. Assign crews in Courts first.");
    const skipped = allCourts.length - courts.length;
    const games = (await loadGames(supabase, "playoff"))
      .filter((g) => g.bracket_round === round && !(round === 1 && (!g.home_team_id || !g.away_team_id)))
      .sort((a, b) => (a.bracket_index ?? 0) - (b.bracket_index ?? 0));
    if (!games.length) fail("No games in that round.");
    for (const [i, g] of games.entries()) {
      if (g.status !== "scheduled") continue;
      const when = new Date(start.getTime() + Math.floor(i / courts.length) * slotMinutes * 60_000);
      ok(
        await supabase.from("games").update({ court_id: courts[i % courts.length].id, slot_start: when.toISOString() }).eq("id", g.id),
        "Could not schedule the round",
      );
    }
    const note = skipped ? ` Skipped ${skipped} court${skipped === 1 ? "" : "s"} without a full crew.` : "";
    return `Scheduled ${games.length} game${games.length === 1 ? "" : "s"} on ${Math.min(courts.length, games.length)} court${Math.min(courts.length, games.length) === 1 ? "" : "s"}.${note}`;
  });
}

export async function resetPlayoffs(includeResults: boolean): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const rows = await loadGames(supabase, "playoff");
    const played = rows.filter((r) => r.status !== "scheduled" && r.home_team_id && r.away_team_id);
    if (played.length && !includeResults) {
      fail(`${played.length} playoff game${played.length === 1 ? " has" : "s have"} started or finished. Tick "Also delete results" to reset anyway.`);
    }
    ok(await supabase.from("games").delete().eq("phase", "playoff"), "Could not reset the bracket");
    ok(await supabase.from("app_settings").update({ bracket_revealed: false }).eq("id", true), "Could not hide the bracket");
    return "Bracket reset and hidden.";
  });
}

export async function setBracketRevealed(revealed: boolean): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    ok(
      await supabase.from("app_settings").update({ bracket_revealed: revealed, updated_at: new Date().toISOString() }).eq("id", true),
      "Could not change the reveal",
    );
    return revealed ? "Bracket revealed to everyone." : "Bracket hidden again.";
  });
}

/**
 * Lunch serving window ("YYYY-MM-DDTHH:MM" Eastern), used for each team's
 * suggested lunch time on the Food Menu tab. Pass two empty strings to clear it.
 */
export async function setLunchWindow(startLocal: string, endLocal: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    if (!startLocal && !endLocal) {
      ok(
        await supabase.from("app_settings").update({ lunch_start: null, lunch_end: null, updated_at: new Date().toISOString() }).eq("id", true),
        "Could not clear the lunch window",
      );
      return "Lunch window cleared. Teams won't see a suggested time.";
    }
    if (!startLocal || !endLocal) fail("Set both a start and an end time.");
    const start = easternToUtc(startLocal);
    const end = easternToUtc(endLocal);
    if (end <= start) fail("Lunch has to end after it starts.");
    ok(
      await supabase
        .from("app_settings")
        .update({ lunch_start: start.toISOString(), lunch_end: end.toISOString(), updated_at: new Date().toISOString() })
        .eq("id", true),
      "Could not save the lunch window",
    );
    return "Lunch window saved. Teams now see a suggested lunch time.";
  });
}

// ---------- announcements and content ----------

export async function sendAnnouncement(title: string, body: string, roles: MemberRole[], centers: string[]): Promise<ActionResult> {
  return run(async () => {
    const { supabase, userId } = await requireAdmin();
    if (!body.trim()) fail("Write a message first.");
    ok(
      await supabase.from("announcements").insert({
        title: title.trim(),
        body: body.trim(),
        target_roles: roles.filter((r) => MEMBER_ROLES.includes(r)),
        target_centers: centers,
        created_by: userId,
      }),
      "Could not send",
    );
    return "Announcement sent.";
  });
}

export async function deleteAnnouncement(id: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    ok(await supabase.from("announcements").delete().eq("id", id), "Could not delete");
    return "Announcement deleted.";
  });
}

export async function saveContent(key: ContentKey, body: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase, userId } = await requireAdmin();
    if (!CONTENT_KEYS.includes(key)) fail("Unknown page.");
    ok(
      await supabase.from("content").upsert({ key, body, updated_by: userId, updated_at: new Date().toISOString() }),
      "Could not save",
    );
    return "Saved.";
  });
}

// ---------- game corrections ----------

export async function reopenGame(gameId: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    ok(await supabase.rpc("admin_reopen_game", { p_game: gameId }), "Could not reopen");
    return "Game reopened for review. The scorekeepers can fix it and finalize again.";
  });
}

export async function voidStat(eventId: number): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    ok(await supabase.rpc("admin_void_stat", { p_event: eventId }), "Could not remove the play");
    return "Play removed. Score updated.";
  });
}

export async function moveGame(gameId: string, courtId: number | null, startLocal: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const slot = startLocal ? easternToUtc(startLocal).toISOString() : null;
    if (courtId && slot) {
      const { data: clash } = await supabase
        .from("games")
        .select("id")
        .eq("court_id", courtId)
        .eq("slot_start", slot)
        .neq("id", gameId)
        .limit(1);
      if (clash?.length) fail("Another game is already on that court at that time.");
    }
    ok(await supabase.from("games").update({ court_id: courtId, slot_start: slot }).eq("id", gameId), "Could not move the game");
    return "Game moved.";
  });
}

/** Pushes this game and every later unstarted game on its court back by `minutes`. */
export async function delayCourt(gameId: string, minutes: number): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireAdmin();
    const mins = Math.round(Number(minutes));
    if (!Number.isFinite(mins) || mins < 1 || mins > 240) fail("Enter a delay between 1 and 240 minutes.");
    const moved = ok(await supabase.rpc("delay_court", { p_game: gameId, p_minutes: mins }), "Could not delay the court") as number;
    return `Moved ${moved} game${moved === 1 ? "" : "s"} back ${mins} minute${mins === 1 ? "" : "s"}.`;
  });
}

// ---------- cleanup ----------

function parseIds(raw: string) {
  return [...new Set(raw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean))];
}

export type CleanupPreview = { ok: boolean; message: string; found: { bkms_id: string; name: string; role: string }[]; missing: string[] };

export async function previewCleanup(raw: string): Promise<CleanupPreview> {
  try {
    const { supabase } = await requireAdmin();
    const ids = parseIds(raw);
    if (!ids.length) return { ok: false, message: "Paste at least one BKMS ID.", found: [], missing: [] };
    const { data, error } = await supabase.from("profiles").select("bkms_id, first_name, last_name, role").in("bkms_id", ids);
    if (error) throw new AdminError(error.message);
    const found = (data ?? []).map((p) => ({ bkms_id: p.bkms_id, name: `${p.first_name} ${p.last_name}`, role: p.role }));
    return { ok: true, message: "", found, missing: ids.filter((i) => !found.some((f) => f.bkms_id === i)) };
  } catch (e) {
    return { ok: false, message: (e as Error).message, found: [], missing: [] };
  }
}

/**
 * Deletes sign in accounts (and their profiles) for the given BKMS IDs.
 * This is the one place the service role key is used: deleting auth users
 * needs Supabase's admin API, which RLS can't grant.
 */
export async function deleteAccounts(raw: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase, userId } = await requireAdmin();
    const ids = parseIds(raw);
    if (!ids.length) fail("Paste at least one BKMS ID.");
    const profiles = ok(await supabase.from("profiles").select("id, bkms_id, role").in("bkms_id", ids), "Could not look up accounts") as {
      id: string;
      bkms_id: string;
      role: string;
    }[];
    if (!profiles.length) fail("None of those BKMS IDs exist.");
    if (profiles.some((p) => p.id === userId)) fail("You can't delete your own account here.");
    const { count: admins } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
    const removingAdmins = profiles.filter((p) => p.role === "admin").length;
    if ((admins ?? 0) - removingAdmins < 1) fail("That would leave no admins.");

    const adminApi = createSupabaseAdmin();
    const done: string[] = [];
    const failed: string[] = [];
    for (const p of profiles) {
      const { error } = await adminApi.auth.admin.deleteUser(p.id);
      if (error) {
        failed.push(
          `${p.bkms_id} (${/foreign key|violates/i.test(error.message) ? "has recorded stats or finalized games" : error.message})`,
        );
      } else done.push(p.bkms_id);
    }
    if (!done.length) fail(`Nothing deleted: ${failed.join(", ")}.`);
    return `Deleted ${done.join(", ")}.${failed.length ? ` Not deleted: ${failed.join(", ")}.` : ""}`;
  });
}

import type { SupabaseClient } from "@supabase/supabase-js";
import type { MemberRole } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";

/**
 * Admin data access. Everything runs as the signed in member, so RLS applies:
 * a non admin who somehow reaches these gets nothing (and the proxy already
 * keeps them off /admin).
 */

export class AdminError extends Error {}

export type AdminContext = { supabase: SupabaseClient; userId: string };

/** Signed in admin or null. Used by pages to show "Admins only" instead of crashing. */
export async function getAdminContext(): Promise<AdminContext | null> {
  const supabase = await createSupabaseServer();
  if (!supabase) return null;
  let userId: string | null = null;
  try {
    const { data } = await supabase.auth.getClaims();
    userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
  } catch {
    return null;
  }
  if (!userId) return null;
  const { data: isAdmin } = await supabase.rpc("is_admin");
  return isAdmin === true ? { supabase, userId } : null;
}

/** For Server Actions: throws unless the caller is an admin. */
export async function requireAdmin(): Promise<AdminContext> {
  const ctx = await getAdminContext();
  if (!ctx) throw new AdminError("Only admins can do that.");
  return ctx;
}

function check<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new AdminError(`Could not load ${what}: ${res.error.message}`);
  return (res.data ?? ([] as unknown)) as T;
}

// ---------- shapes ----------

export type Member = {
  id: string;
  bkms_id: string;
  first_name: string;
  last_name: string;
  center: string;
  role: MemberRole;
};
export type Team = { id: string; team_number: number | null; name: string; center: string };
export type Court = { id: number; name: string };
export type GameRow = {
  id: string;
  phase: "regular" | "playoff";
  round: number | null;
  court_id: number | null;
  slot_start: string | null;
  home_team_id: string | null;
  away_team_id: string | null;
  status: string;
  period: number;
  home_score: number;
  away_score: number;
  bracket_round: number | null;
  bracket_index: number | null;
  finalized_at: string | null;
};
export type CourtOfficial = { court_id: number; profile_id: string; duty: "ref" | "stats" | "clock" };

const GAME_COLS =
  "id, phase, round, court_id, slot_start, home_team_id, away_team_id, status, period, home_score, away_score, bracket_round, bracket_index, finalized_at";

export const fullName = (m: Pick<Member, "first_name" | "last_name">) => `${m.first_name} ${m.last_name}`.trim();

// ---------- loaders ----------

export async function loadMembers(sb: SupabaseClient) {
  const members = check<Member[]>(
    await sb.from("profiles").select("id, bkms_id, first_name, last_name, center, role").order("last_name").order("first_name"),
    "members",
  );
  const links = check<{ team_id: string; profile_id: string }[]>(
    await sb.from("team_members").select("team_id, profile_id"),
    "team members",
  );
  return { members, links };
}

/** Smruti bhet clothing size per member (profile id -> size), from the import. */
export async function loadSizes(sb: SupabaseClient) {
  const rows = check<{ profile_id: string | null; shirt_size: string | null }[]>(
    await sb.from("smruti_bhet").select("profile_id, shirt_size").not("profile_id", "is", null),
    "sizes",
  );
  return new Map(rows.filter((r) => r.profile_id && r.shirt_size).map((r) => [r.profile_id!, r.shirt_size!]));
}

export async function loadTeams(sb: SupabaseClient) {
  return check<Team[]>(
    await sb.from("teams").select("id, team_number, name, center").order("team_number", { nullsFirst: false }).order("name"),
    "teams",
  );
}

export async function loadCourts(sb: SupabaseClient) {
  return check<Court[]>(await sb.from("courts").select("id, name").order("id"), "courts");
}

export async function loadCourtOfficials(sb: SupabaseClient) {
  return check<CourtOfficial[]>(await sb.from("court_officials").select("court_id, profile_id, duty"), "officials");
}

export async function loadGames(sb: SupabaseClient, phase?: "regular" | "playoff") {
  let q = sb.from("games").select(GAME_COLS);
  if (phase) q = q.eq("phase", phase);
  return check<GameRow[]>(await q.order("slot_start", { ascending: true, nullsFirst: false }), "games");
}

export async function loadGame(sb: SupabaseClient, id: string) {
  const res = await sb.from("games").select(GAME_COLS).eq("id", id).maybeSingle();
  if (res.error) throw new AdminError(`Could not load the game: ${res.error.message}`);
  return res.data as GameRow | null;
}

export type StatEvent = {
  id: number;
  player_id: string;
  team_id: string;
  kind: string;
  value: number;
  period: number;
  created_at: string;
  voided_at: string | null;
};

export async function loadGameEvents(sb: SupabaseClient, gameId: string) {
  return check<StatEvent[]>(
    await sb
      .from("stat_events")
      .select("id, player_id, team_id, kind, value, period, created_at, voided_at")
      .eq("game_id", gameId)
      .order("id", { ascending: false })
      .limit(200),
    "plays",
  );
}

export async function loadSettings(sb: SupabaseClient) {
  const res = await sb.from("app_settings").select("bracket_revealed, lunch_start, lunch_end").maybeSingle();
  if (res.error) throw new AdminError(`Could not load settings: ${res.error.message}`);
  return {
    bracketRevealed: Boolean(res.data?.bracket_revealed),
    lunchStart: (res.data?.lunch_start as string | null) ?? null,
    lunchEnd: (res.data?.lunch_end as string | null) ?? null,
  };
}

export type Announcement = {
  id: string;
  title: string;
  body: string;
  target_roles: MemberRole[];
  target_centers: string[];
  created_at: string;
  created_by: string | null;
};

export async function loadAnnouncements(sb: SupabaseClient) {
  return check<Announcement[]>(
    await sb
      .from("announcements")
      .select("id, title, body, target_roles, target_centers, created_at, created_by")
      .order("created_at", { ascending: false })
      .limit(100),
    "announcements",
  );
}

export const CONTENT_KEYS = ["event_schedule", "food_menu"] as const;
export type ContentKey = (typeof CONTENT_KEYS)[number];

export async function loadContent(sb: SupabaseClient) {
  const rows = check<{ key: string; body: string; updated_at: string }[]>(
    await sb.from("content").select("key, body, updated_at").in("key", [...CONTENT_KEYS]),
    "content",
  );
  return Object.fromEntries(CONTENT_KEYS.map((k) => [k, rows.find((r) => r.key === k) ?? null])) as Record<
    ContentKey,
    { body: string; updated_at: string } | null
  >;
}

export type ActivityEntry = {
  id: number;
  actor: string | null;
  action: string;
  game_id: string | null;
  details: Record<string, unknown>;
  at: string;
};

export async function loadActivity(sb: SupabaseClient, limit = 150) {
  return check<ActivityEntry[]>(
    await sb.from("activity_log").select("id, actor, action, game_id, details, at").order("at", { ascending: false }).limit(limit),
    "activity",
  );
}

/** Lookup maps used by several pages. */
export function byId<T extends { id: string | number }>(rows: T[]) {
  return new Map(rows.map((r) => [r.id, r] as const));
}

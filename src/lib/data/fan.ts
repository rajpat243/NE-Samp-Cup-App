/**
 * Server side reads for the member facing pages. Everything runs as the signed
 * in member, so row level security decides what comes back (for example,
 * playoff games stay hidden until the bracket reveal).
 */
import { cache } from "react";
import { createSupabaseServer } from "@/lib/supabase/server";
import {
  bracketFromGames,
  leaderSets,
  shortName,
  sortGames,
  teamRecord,
  toGameView,
  type AnnouncementView,
  type GameRow,
  type GameView,
  type LeaderSets,
  type PlayerGameRow,
} from "./fan-shape";
import type { LunchWindow } from "@/lib/tournament/lunch";

const GAME_SELECT =
  "id, phase, round, bracket_round, bracket_index, status, period, slot_start, home_score, away_score, home_team_id, away_team_id, " +
  "court:courts(name), home:teams!games_home_team_id_fkey(id, name), away:teams!games_away_team_id_fkey(id, name)";

/** Every game the member may see, as raw rows. Deduped per request. */
export const listGameRows = cache(async (): Promise<GameRow[]> => {
  const supabase = await createSupabaseServer();
  if (!supabase) return [];
  const { data, error } = await supabase.from("games").select(GAME_SELECT).returns<GameRow[]>();
  if (error) throw new Error(`Could not load games: ${error.message}`);
  return data ?? [];
});

export async function listGames(): Promise<GameView[]> {
  // Playoff games with a team still to be decided stay off the list (the bracket shows them).
  return sortGames((await listGameRows()).filter((g) => g.home_team_id && g.away_team_id).map(toGameView));
}

// ---------- Leaderboard ----------

type NameRow = { id: string; first_name: string; last_name: string };
type TeamNameRow = { id: string; name: string };

export async function listLeaderSets(): Promise<LeaderSets> {
  const empty: LeaderSets = { regular: [], all: [], playoff: [] };
  const supabase = await createSupabaseServer();
  if (!supabase) return empty;
  const [lines, games, profiles, teams] = await Promise.all([
    supabase.from("player_game_stats").select("game_id, player_id, team_id, pts, reb, stl, blk").returns<PlayerGameRow[]>(),
    supabase.from("games").select("id, phase").returns<{ id: string; phase: "regular" | "playoff" }[]>(),
    supabase.from("profiles").select("id, first_name, last_name").returns<NameRow[]>(),
    supabase.from("teams").select("id, name").returns<TeamNameRow[]>(),
  ]);
  if (lines.error) throw new Error(`Could not load stats: ${lines.error.message}`);
  return leaderSets(
    lines.data ?? [],
    new Map((games.data ?? []).map((g) => [g.id, g.phase])),
    new Map((profiles.data ?? []).map((p) => [p.id, shortName(p.first_name, p.last_name)])),
    new Map((teams.data ?? []).map((t) => [t.id, t.name])),
  );
}

// ---------- Playoffs ----------

export async function getBracket() {
  const supabase = await createSupabaseServer();
  if (!supabase) return { revealed: false, ...bracketFromGames([]) };
  const [settings, rows] = await Promise.all([
    supabase.from("app_settings").select("bracket_revealed").maybeSingle<{ bracket_revealed: boolean }>(),
    listGameRows(),
  ]);
  return { revealed: settings.data?.bracket_revealed ?? false, ...bracketFromGames(rows) };
}

// ---------- Team page ----------

export type RosterLine = {
  playerId: string;
  name: string;
  center: string;
  games: number;
  pts: number;
  reb: number;
  stl: number;
  blk: number;
  pf: number;
};

export type TeamPage = {
  id: string;
  name: string;
  center: string;
  record: { wins: number; losses: number };
  roster: RosterLine[];
  totals: Omit<RosterLine, "playerId" | "name" | "center" | "games">;
  games: GameView[];
};

type MemberRow = { profile: { id: string; first_name: string; last_name: string; center: string } | null };

export async function getTeamPage(teamId: string): Promise<TeamPage | null> {
  const supabase = await createSupabaseServer();
  if (!supabase) return null;
  const [team, members, totals, rows] = await Promise.all([
    supabase.from("teams").select("id, name, center").eq("id", teamId).maybeSingle<{ id: string; name: string; center: string }>(),
    supabase
      .from("team_members")
      .select("profile:profiles(id, first_name, last_name, center)")
      .eq("team_id", teamId)
      .returns<MemberRow[]>(),
    supabase.from("player_totals").select("player_id, games, pts, reb, stl, blk, pf").eq("team_id", teamId),
    listGameRows(),
  ]);
  if (!team.data) return null;

  const statsBy = new Map((totals.data ?? []).map((t) => [t.player_id as string, t]));
  const roster: RosterLine[] = (members.data ?? [])
    .flatMap((m) => (m.profile ? [m.profile] : []))
    .map((p) => {
      const s = statsBy.get(p.id);
      return {
        playerId: p.id,
        name: `${p.first_name} ${p.last_name}`,
        center: p.center,
        games: s?.games ?? 0,
        pts: s?.pts ?? 0,
        reb: s?.reb ?? 0,
        stl: s?.stl ?? 0,
        blk: s?.blk ?? 0,
        pf: s?.pf ?? 0,
      };
    })
    .sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name));

  const totalsSum = roster.reduce(
    (acc, r) => ({ pts: acc.pts + r.pts, reb: acc.reb + r.reb, stl: acc.stl + r.stl, blk: acc.blk + r.blk, pf: acc.pf + r.pf }),
    { pts: 0, reb: 0, stl: 0, blk: 0, pf: 0 },
  );
  const games = sortGames(
    rows.filter((g) => g.home_team_id === teamId || g.away_team_id === teamId).map(toGameView),
  );
  return {
    id: team.data.id,
    name: team.data.name,
    center: team.data.center,
    record: teamRecord(teamId, games),
    roster,
    totals: totalsSum,
    games,
  };
}

// ---------- Home ----------

const whenFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export async function getHomeExtras(teamId: string | null) {
  const supabase = await createSupabaseServer();
  if (!supabase)
    return {
      myGames: [] as GameView[],
      eventSchedule: "",
      foodMenu: "",
      announcements: [] as AnnouncementView[],
      lunchWindow: null as LunchWindow | null,
    };
  const [content, announcements, rows, settings] = await Promise.all([
    supabase.from("content").select("key, body").in("key", ["event_schedule", "food_menu"]),
    supabase
      .from("announcements")
      .select("id, title, body, created_at")
      .order("created_at", { ascending: false })
      .limit(10),
    teamId ? listGameRows() : Promise.resolve([] as GameRow[]),
    supabase.from("app_settings").select("lunch_start, lunch_end").maybeSingle<{ lunch_start: string | null; lunch_end: string | null }>(),
  ]);
  const lunch = settings.data;
  const body = (key: string) => (content.data ?? []).find((c) => c.key === key)?.body ?? "";
  return {
    myGames: sortGames(rows.filter((g) => g.home_team_id === teamId || g.away_team_id === teamId).map(toGameView)),
    eventSchedule: body("event_schedule"),
    foodMenu: body("food_menu"),
    lunchWindow: lunch?.lunch_start && lunch.lunch_end ? { start: lunch.lunch_start, end: lunch.lunch_end } : null,
    announcements: (announcements.data ?? []).map((a) => ({
      id: a.id as string,
      title: (a.title as string) ?? "",
      body: a.body as string,
      createdAt: a.created_at as string,
      when: whenFmt.format(new Date(a.created_at as string)),
    })),
  };
}

// ---------- Champion ----------

/** Names and center of the winning team, for the championship popup. */
export async function getChampionTeam(teamId: string): Promise<{ center: string; players: string[] }> {
  const supabase = await createSupabaseServer();
  if (!supabase) return { center: "", players: [] };
  const [team, members] = await Promise.all([
    supabase.from("teams").select("center").eq("id", teamId).maybeSingle<{ center: string }>(),
    supabase
      .from("team_members")
      .select("profile:profiles(id, first_name, last_name, center)")
      .eq("team_id", teamId)
      .returns<MemberRow[]>(),
  ]);
  const players = (members.data ?? [])
    .flatMap((m) => (m.profile ? [`${m.profile.first_name} ${m.profile.last_name}`.trim()] : []))
    .sort((a, b) => a.localeCompare(b));
  return { center: team.data?.center ?? "", players };
}

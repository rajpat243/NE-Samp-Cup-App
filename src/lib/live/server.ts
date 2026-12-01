import { createSupabaseServer } from "@/lib/supabase/server";
import {
  dutiesFor,
  officialsFor,
  playerName,
  type CourtOfficialRow,
  type GameOfficialRow,
} from "./derive";
import {
  EVENT_COLUMNS,
  GAME_COLUMNS,
  type Duty,
  type GameBundle,
  type GameRow,
  type Official,
  type StatEvent,
  type TeamSide,
} from "./types";

type ProfileName = { id: string; first_name: string; last_name: string; bkms_id: string };

async function client() {
  const supabase = await createSupabaseServer();
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

async function loadTeam(supabase: Awaited<ReturnType<typeof client>>, teamId: string | null): Promise<TeamSide | null> {
  if (!teamId) return null;
  const [{ data: team }, { data: members }] = await Promise.all([
    supabase.from("teams").select("id, name").eq("id", teamId).maybeSingle<{ id: string; name: string }>(),
    supabase
      .from("team_members")
      .select("profile_id, profiles(id, first_name, last_name, bkms_id)")
      .eq("team_id", teamId)
      .returns<{ profile_id: string; profiles: ProfileName | ProfileName[] | null }[]>(),
  ]);
  if (!team) return null;
  const players = (members ?? [])
    .map((m) => (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles))
    .filter((p): p is ProfileName => !!p)
    .map((p) => ({ id: p.id, firstName: p.first_name, lastName: p.last_name, bkmsId: p.bkms_id }))
    .sort((a, b) => a.firstName.localeCompare(b.firstName));
  return { id: team.id, name: team.name, players };
}

async function officialRows(supabase: Awaited<ReturnType<typeof client>>) {
  const [{ data: courtRows }, { data: gameRows }] = await Promise.all([
    supabase.from("court_officials").select("court_id, profile_id, duty").returns<CourtOfficialRow[]>(),
    supabase.from("game_officials").select("game_id, profile_id, duty").returns<GameOfficialRow[]>(),
  ]);
  return { courtRows: courtRows ?? [], gameRows: gameRows ?? [] };
}

async function namesFor(supabase: Awaited<ReturnType<typeof client>>, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const { data } = await supabase
    .from("profiles")
    .select("id, first_name, last_name, bkms_id")
    .in("id", ids)
    .returns<ProfileName[]>();
  return new Map((data ?? []).map((p) => [p.id, playerName({ firstName: p.first_name, lastName: p.last_name })]));
}

/** One game with teams, rosters, events and officials. Null if missing or hidden by RLS. */
export async function loadGameBundle(gameId: string): Promise<GameBundle | null> {
  if (!/^[0-9a-f-]{36}$/i.test(gameId)) return null;
  const supabase = await client();
  const { data: game } = await supabase.from("games").select(GAME_COLUMNS).eq("id", gameId).maybeSingle<GameRow>();
  if (!game) return null;

  const [home, away, court, eventsRes, { courtRows, gameRows }] = await Promise.all([
    loadTeam(supabase, game.home_team_id),
    loadTeam(supabase, game.away_team_id),
    game.court_id
      ? supabase.from("courts").select("name").eq("id", game.court_id).maybeSingle<{ name: string }>()
      : Promise.resolve({ data: null }),
    supabase.from("stat_events").select(EVENT_COLUMNS).eq("game_id", gameId).order("id").returns<StatEvent[]>(),
    officialRows(supabase),
  ]);

  const crew = officialsFor(game, courtRows, gameRows);
  const names = await namesFor(supabase, crew.map((o) => o.profileId));
  const officials: Official[] = crew.map((o) => ({ ...o, name: names.get(o.profileId) ?? "Official" }));

  return {
    game,
    court: court.data?.name ?? null,
    home,
    away,
    events: eventsRes.data ?? [],
    officials,
  };
}

export type AssignmentGame = GameRow & {
  court: string | null;
  homeName: string | null;
  awayName: string | null;
  myDuties: Duty[];
  officials: Official[];
};

/**
 * Games the member officiates (optionally only for some duties). With `all`
 * (admins) every game is returned, with the member's duties where they have any.
 */
export async function loadAssignments(
  profileId: string,
  opts: { duties?: Duty[]; all?: boolean } = {},
): Promise<AssignmentGame[]> {
  const supabase = await client();
  const [{ data: games }, { data: teams }, { data: courts }, { courtRows, gameRows }] = await Promise.all([
    supabase.from("games").select(GAME_COLUMNS).order("slot_start", { ascending: true }).returns<GameRow[]>(),
    supabase.from("teams").select("id, name").returns<{ id: string; name: string }[]>(),
    supabase.from("courts").select("id, name").returns<{ id: number; name: string }[]>(),
    officialRows(supabase),
  ]);
  const teamName = new Map((teams ?? []).map((t) => [t.id, t.name]));
  const courtName = new Map((courts ?? []).map((c) => [c.id, c.name]));

  const mine = (games ?? [])
    // Playoff games show up only once both teams are known.
    .filter((g) => g.home_team_id && g.away_team_id)
    .map((g) => ({ g, duties: dutiesFor(g, profileId, courtRows, gameRows) }))
    .filter(({ duties }) =>
      opts.all ? true : duties.some((d) => !opts.duties || opts.duties.includes(d)),
    );

  const crewIds = new Set<string>();
  const crews = new Map(
    mine.map(({ g }) => {
      const crew = officialsFor(g, courtRows, gameRows);
      crew.forEach((o) => crewIds.add(o.profileId));
      return [g.id, crew];
    }),
  );
  const names = await namesFor(supabase, [...crewIds]);

  return mine.map(({ g, duties }) => ({
    ...g,
    court: g.court_id ? (courtName.get(g.court_id) ?? null) : null,
    homeName: g.home_team_id ? (teamName.get(g.home_team_id) ?? null) : null,
    awayName: g.away_team_id ? (teamName.get(g.away_team_id) ?? null) : null,
    myDuties: duties,
    officials: (crews.get(g.id) ?? []).map((o) => ({ ...o, name: names.get(o.profileId) ?? "Official" })),
  }));
}

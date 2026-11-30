import { cache } from "react";
import type { MemberRole } from "./auth";
import { createSupabaseServer } from "./supabase/server";
import { greeting, initials } from "./tournament/greeting";
import type { ThemePref } from "@/components/theme";

export type CurrentMember = {
  id: string;
  bkmsId: string;
  firstName: string;
  lastName: string;
  center: string;
  role: MemberRole;
  themePref: ThemePref;
  greeting: string;
  initials: string;
  team: { id: string; name: string; wins: number; losses: number } | null;
  stats: { pts: number; reb: number; stl: number; blk: number };
};

type ProfileRow = {
  id: string;
  bkms_id: string;
  first_name: string;
  last_name: string;
  center: string;
  role: MemberRole;
  theme_pref: ThemePref;
  // profile_id is unique in team_members, so PostgREST embeds a single object, not an array.
  team_members: TeamMemberEmbed | TeamMemberEmbed[] | null;
};

type TeamMemberEmbed = { team_id: string; teams: { id: string; name: string } | null };

/**
 * The signed in member with their team, record and tournament totals.
 * Null when signed out or Supabase isn't configured. Deduped per request.
 */
export const getCurrentMember = cache(async (): Promise<CurrentMember | null> => {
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

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, bkms_id, first_name, last_name, center, role, theme_pref, team_members(team_id, teams(id, name))")
    .eq("id", userId)
    .maybeSingle<ProfileRow>();
  if (!profile) return null;

  const membership = Array.isArray(profile.team_members) ? profile.team_members[0] : profile.team_members;
  const teamRow = membership?.teams ?? null;

  const [totals, games] = await Promise.all([
    supabase.from("player_totals").select("pts, reb, stl, blk").eq("player_id", userId),
    teamRow
      ? supabase
          .from("games")
          .select("home_team_id, away_team_id, home_score, away_score")
          .eq("phase", "regular")
          .eq("status", "final")
          .or(`home_team_id.eq.${teamRow.id},away_team_id.eq.${teamRow.id}`)
      : Promise.resolve({ data: [] as { home_team_id: string; away_team_id: string; home_score: number; away_score: number }[] }),
  ]);

  const stats = { pts: 0, reb: 0, stl: 0, blk: 0 };
  for (const row of (totals.data ?? []) as Partial<typeof stats>[]) {
    stats.pts += row.pts ?? 0;
    stats.reb += row.reb ?? 0;
    stats.stl += row.stl ?? 0;
    stats.blk += row.blk ?? 0;
  }

  let wins = 0;
  let losses = 0;
  for (const g of games.data ?? []) {
    const mine = g.home_team_id === teamRow?.id ? g.home_score : g.away_score;
    const theirs = g.home_team_id === teamRow?.id ? g.away_score : g.home_score;
    if (mine > theirs) wins++;
    else if (theirs > mine) losses++;
  }

  const name = { firstName: profile.first_name, lastName: profile.last_name };
  return {
    id: profile.id,
    bkmsId: profile.bkms_id,
    firstName: profile.first_name,
    lastName: profile.last_name,
    center: profile.center,
    role: profile.role,
    themePref: profile.theme_pref,
    greeting: greeting(name),
    initials: initials(name),
    team: teamRow ? { id: teamRow.id, name: teamRow.name, wins, losses } : null,
    stats,
  };
});

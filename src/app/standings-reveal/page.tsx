import { Suspense } from "react";
import { StandingsReveal, type RevealTeam } from "@/components/reveal/StandingsReveal";
import { getAdminContext, loadGames, loadTeams } from "@/lib/data/admin";
import { computeStandings } from "@/lib/tournament/standings";

export const metadata = { title: "Standings reveal · NE Samp Cup" };

async function Reveal() {
  const ctx = await getAdminContext();
  if (!ctx) {
    return <p style={{ color: "#fff", padding: 40, fontSize: 24 }}>Admins only.</p>;
  }
  const [teams, games] = await Promise.all([loadTeams(ctx.supabase), loadGames(ctx.supabase, "regular")]);
  const finals = games
    .filter((g) => g.status === "final" && g.home_team_id && g.away_team_id)
    .map((g) => ({ homeTeamId: g.home_team_id!, awayTeamId: g.away_team_id!, homeScore: g.home_score, awayScore: g.away_score }));
  const team = new Map(teams.map((t) => [t.id, t]));
  const top: RevealTeam[] = computeStandings(
    teams.map((t) => t.id),
    finals,
  )
    .slice(0, 16)
    .map((r) => ({
      seed: r.rank,
      name: team.get(r.teamId)?.name ?? "Team",
      center: team.get(r.teamId)?.center ?? "",
      record: `${r.wins}-${r.losses}`,
    }));
  return <StandingsReveal teams={top} unfinished={games.length - finals.length} />;
}

/**
 * Full screen final standings reveal for the venue TV, opened from Admin →
 * Standings. Outside the (app) group so there's no header, nav or footer.
 */
export default function StandingsRevealPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", background: "#05070d" }} />}>
      <Reveal />
    </Suspense>
  );
}

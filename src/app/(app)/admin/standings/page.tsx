import { Suspense } from "react";
import { buttonCls } from "@/components/admin/styles";
import { AdminSkeleton, AdminsOnly, Section, teamAbbr } from "@/components/admin/shared";
import { Avatar, Card, cn, EmptyState } from "@/components/ui";
import { getAdminContext, loadGames, loadTeams } from "@/lib/data/admin";
import { computeStandings } from "@/lib/tournament/standings";

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

async function Standings() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const [teams, games] = await Promise.all([loadTeams(ctx.supabase), loadGames(ctx.supabase, "regular")]);
  const finals = games
    .filter((g) => g.status === "final" && g.home_team_id && g.away_team_id)
    .map((g) => ({ homeTeamId: g.home_team_id!, awayTeamId: g.away_team_id!, homeScore: g.home_score, awayScore: g.away_score }));
  const rows = computeStandings(
    teams.map((t) => t.id),
    finals,
  );
  const name = new Map(teams.map((t) => [t.id, t.name]));
  const center = new Map(teams.map((t) => [t.id, t.center]));
  const left = games.length - finals.length;

  return (
    <Section title="Standings">
      <p className="text-sm text-muted">
        Admins only, so the bracket reveal stays a surprise. Order: wins, then point differential (capped at 20 per game),
        then RPI (25% own win rate, 50% opponents&apos;, 25% opponents&apos; opponents&apos;). Top 16 make the playoffs.
      </p>
      <p className="text-sm font-semibold text-text">
        {finals.length} of {games.length} regular season games final{left ? ` · ${left} to go` : ""}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <a href="/standings-reveal" target="_blank" rel="noopener" className={buttonCls("primary", "md")}>
          Launch standings reveal
        </a>
        <p className="text-xs text-muted">
          Opens a full screen page to cast to the TV. Each click reveals the next team, from 16 up to 1.
        </p>
      </div>
      {!teams.length ? (
        <EmptyState message="No teams yet." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-chip text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-3 py-3">#</th>
                  <th className="px-3 py-3">Team</th>
                  <th className="px-3 py-3 text-right">W</th>
                  <th className="px-3 py-3 text-right">L</th>
                  <th className="px-3 py-3 text-right">PF</th>
                  <th className="px-3 py-3 text-right">PA</th>
                  <th className="px-3 py-3 text-right" title="Point differential, each game capped at ±20">
                    Diff*
                  </th>
                  <th className="px-3 py-3 text-right">RPI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {rows.map((r) => (
                  <tr key={r.teamId} className={cn(r.rank === 16 && "border-b-2 border-b-orange")}>
                    <td className={cn("px-3 py-2.5 font-bold tabular-nums", r.rank <= 16 ? "text-orange" : "text-muted")}>
                      {r.rank}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <Avatar label={teamAbbr(name.get(r.teamId))} size="sm" />
                        <div className="min-w-0">
                          <p className="leading-tight font-semibold break-words text-text">{name.get(r.teamId)}</p>
                          <p className="text-xs text-muted">
                            {center.get(r.teamId)}
                            {r.unresolvedTie && <span className="ml-1 font-semibold text-orange">· tie not broken</span>}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums text-text">{r.wins}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted">{r.losses}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted">{r.pointsFor}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted">{r.pointsAgainst}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-text">{signed(r.cappedDiff)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted">{r.rpi.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {rows.some((r) => r.unresolvedTie) && (
        <p className="text-sm text-orange">
          Some teams are still level on wins, differential and RPI. They&apos;re listed by name; decide the order before
          generating the bracket.
        </p>
      )}
    </Section>
  );
}

export default function StandingsPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Standings />
    </Suspense>
  );
}

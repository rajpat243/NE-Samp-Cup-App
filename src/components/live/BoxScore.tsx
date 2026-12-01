import { Card, cn } from "@/components/ui";
import { boxScore, describeEvent, eventBadge, playerName, recentPlays, teamTotals } from "@/lib/live/derive";
import type { StatEvent, TeamSide } from "@/lib/live/types";

export function StatusTag({ status }: { status: "ok" | "fouled_out" | "ejected" }) {
  if (status === "ok") return null;
  return (
    <span
      className={cn(
        "ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase",
        status === "ejected" ? "bg-red-500/15 text-red-500" : "bg-chip text-chip-text",
      )}
    >
      {status === "ejected" ? "Ejected" : "Fouled out"}
    </span>
  );
}

export function TeamBoxScore({ team, events }: { team: TeamSide; events: StatEvent[] }) {
  const lines = boxScore(team, events);
  const totals = teamTotals(lines);
  return (
    <div className="min-w-0">
      <p className="mb-2 text-sm font-bold text-navy">{team.name}</p>
      <div className="no-scrollbar overflow-x-auto">
        <table className="w-full min-w-[320px] text-sm">
          <thead>
            <tr className="text-left text-xs tracking-wider text-muted uppercase">
              <th className="py-1 pr-2 font-semibold">Player</th>
              {["Pts", "Reb", "Stl", "Blk", "Pf"].map((h) => (
                <th key={h} className="px-1 py-1 text-right font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} className={cn("border-t border-card-border", l.status !== "ok" && "opacity-60")}>
                <td className="py-1.5 pr-2 font-medium whitespace-nowrap">
                  {l.name}
                  <StatusTag status={l.status} />
                </td>
                <td className="px-1 text-right font-bold text-orange tabular-nums">{l.pts}</td>
                <td className="px-1 text-right tabular-nums">{l.reb}</td>
                <td className="px-1 text-right tabular-nums">{l.stl}</td>
                <td className="px-1 text-right tabular-nums">{l.blk}</td>
                <td className="px-1 text-right tabular-nums">{l.pf}</td>
              </tr>
            ))}
            <tr className="border-t border-card-border font-bold">
              <td className="py-1.5 pr-2">Team</td>
              <td className="px-1 text-right text-orange tabular-nums">{totals.pts}</td>
              <td className="px-1 text-right tabular-nums">{totals.reb}</td>
              <td className="px-1 text-right tabular-nums">{totals.stl}</td>
              <td className="px-1 text-right tabular-nums">{totals.blk}</td>
              <td className="px-1 text-right tabular-nums">{totals.pf}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function BoxScoreCard({ home, away, events }: { home: TeamSide | null; away: TeamSide | null; events: StatEvent[] }) {
  if (!home && !away) return null;
  return (
    <Card className="space-y-5 px-4 py-4 sm:px-6">
      {home && <TeamBoxScore team={home} events={events} />}
      {away && <TeamBoxScore team={away} events={events} />}
    </Card>
  );
}

export function RecentPlays({
  events,
  home,
  away,
  limit = 10,
}: {
  events: StatEvent[];
  home: TeamSide | null;
  away: TeamSide | null;
  limit?: number;
}) {
  const plays = recentPlays(events, limit);
  const players = new Map([...(home?.players ?? []), ...(away?.players ?? [])].map((p) => [p.id, p]));
  const teamName = (id: string) => (id === home?.id ? home.name : id === away?.id ? away.name : "");
  return (
    <Card className="px-4 py-4 sm:px-6">
      <p className="mb-2 text-sm font-bold text-navy">Recent plays</p>
      {plays.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">No plays yet.</p>
      ) : (
        <ul className="divide-y divide-card-border" data-testid="recent-plays">
          {plays.map((e) => {
            const p = players.get(e.player_id);
            return (
              <li key={e.id} className="flex items-center gap-3 py-2 text-sm">
                <span
                  className={cn(
                    "grid h-8 w-11 shrink-0 place-items-center rounded-lg text-xs font-extrabold",
                    e.kind === "pts" ? "bg-orange-soft text-orange" : "bg-chip text-chip-text",
                  )}
                >
                  {eventBadge(e)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{p ? playerName(p) : "Player"}</span>
                  <span className="text-muted"> · {describeEvent(e)}</span>
                  <span className="block text-xs break-words text-muted">{teamName(e.team_id)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

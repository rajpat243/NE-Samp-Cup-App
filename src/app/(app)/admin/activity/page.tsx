import Link from "next/link";
import { Suspense } from "react";
import { AdminSkeleton, AdminsOnly, Section, teamAbbr } from "@/components/admin/shared";
import { Card, EmptyState } from "@/components/ui";
import { fullName, getAdminContext, loadActivity, loadGames, loadMembers, loadTeams } from "@/lib/data/admin";
import { fmtDayTime } from "../_lib/time";

export const metadata = { title: "Activity · Admin" };

const ACTION_LABEL: Record<string, string> = {
  game_started: "started the game",
  game_ended: "ended play, sent to review",
  game_finalized: "submitted the final score",
  game_reopened: "reopened the game",
  stat_voided: "removed a play",
  player_fouled_out: "recorded a 5th foul",
  player_ejected: "recorded an ejection",
  role_changed: "changed a role",
};

function describe(action: string, details: Record<string, unknown>, member: (id: string) => string) {
  const base = ACTION_LABEL[action] ?? action.replaceAll("_", " ");
  if (action === "role_changed" && typeof details.profile === "string") {
    return `made ${member(details.profile)} ${details.role === "admin" ? "an admin" : `a ${String(details.role)}`}`;
  }
  if (action.startsWith("player_") && typeof details.player === "string") {
    return `${base}: ${member(details.player)} ${action === "player_ejected" ? "ejected" : "fouled out"}`;
  }
  if ((action === "game_finalized" || action === "game_ended") && details.home !== undefined) {
    return `${base} (${details.home} to ${details.away})`;
  }
  return base;
}

async function Activity() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const [log, { members }, games, teams] = await Promise.all([
    loadActivity(ctx.supabase),
    loadMembers(ctx.supabase),
    loadGames(ctx.supabase),
    loadTeams(ctx.supabase),
  ]);
  const who = new Map(members.map((m) => [m.id, fullName(m)]));
  const team = new Map(teams.map((t) => [t.id, t.name]));
  const game = new Map(games.map((g) => [g.id, g]));
  const member = (id: string) => who.get(id) ?? "a member";

  return (
    <Section title="Activity">
      <p className="text-sm text-muted">Latest 150 scoring and admin actions: who started and ended games, corrections and role changes.</p>
      {log.length === 0 ? (
        <EmptyState message="Nothing logged yet." />
      ) : (
        <Card className="divide-y divide-card-border">
          {log.map((e) => {
            const g = e.game_id ? game.get(e.game_id) : undefined;
            return (
              <div key={e.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                <span className="shrink-0 text-xs font-semibold text-muted tabular-nums sm:w-36">{fmtDayTime(e.at)}</span>
                <p className="min-w-0 flex-1 text-sm text-text">
                  <span className="font-bold">{e.actor ? member(e.actor) : "System"}</span>{" "}
                  {describe(e.action, e.details ?? {}, member)}
                </p>
                {g && (
                  <Link href={`/admin/game?id=${g.id}`} className="shrink-0 text-sm font-semibold text-navy hover:underline">
                    {teamAbbr(g.home_team_id ? team.get(g.home_team_id) : null)} vs {teamAbbr(g.away_team_id ? team.get(g.away_team_id) : null)}
                  </Link>
                )}
              </div>
            );
          })}
        </Card>
      )}
    </Section>
  );
}

export default function ActivityPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Activity />
    </Suspense>
  );
}

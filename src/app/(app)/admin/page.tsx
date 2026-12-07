import Link from "next/link";
import { Suspense } from "react";
import { LiveRefresher } from "@/components/admin/kit";
import { buttonCls } from "@/components/admin/styles";
import { GridLegend, MasterGrid } from "@/components/admin/MasterGrid";
import { RunningLateList, type LateCandidate } from "@/components/admin/RunningLateList";
import { AdminSkeleton, AdminsOnly, Section, Stat, STATUS_LABEL } from "@/components/admin/shared";
import { OpenMissingAlerts } from "@/components/live/MissingTeam";
import { Card } from "@/components/ui";
import { getAdminContext, loadCourts, loadGames, loadTeams } from "@/lib/data/admin";
import { anyLive, buildGrid, toneOf, type GridGame } from "./_lib/grid";
import { fmtTime } from "./_lib/time";

async function Overview() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const [courts, games, teams] = await Promise.all([loadCourts(ctx.supabase), loadGames(ctx.supabase), loadTeams(ctx.supabase)]);
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const gridGames: GridGame[] = games.map((g) => ({
    id: g.id,
    court_id: g.court_id,
    slot_start: g.slot_start,
    status: g.status,
    phase: g.phase,
    home: (g.home_team_id && teamName.get(g.home_team_id)) || "TBD",
    away: (g.away_team_id && teamName.get(g.away_team_id)) || (g.phase === "playoff" && g.bracket_round === 1 ? "Bye" : "TBD"),
    home_score: g.home_score,
    away_score: g.away_score,
  }));
  // Byes never get played, so keep them off the grid.
  const playable = gridGames.filter((g) => g.away !== "Bye");
  // Later playoff rounds wait for winners; don't nag about placing them until both teams are known.
  const waiting = new Set(games.filter((g) => g.phase === "playoff" && (!g.home_team_id || !g.away_team_id)).map((g) => g.id));
  const grid = buildGrid(courts, playable);
  const live = playable.filter((g) => toneOf(g.status) === "live").length;
  const final = playable.filter((g) => g.status === "final").length;
  const courtName = new Map(courts.map((c) => [c.id, c.name]));
  // Unstarted games with both teams set; the client list decides which are late right now.
  const lateCandidates: LateCandidate[] = playable
    .filter((g) => g.status === "scheduled" && g.slot_start && !waiting.has(g.id) && g.home !== "TBD" && g.away !== "TBD")
    .map((g) => ({
      id: g.id,
      slot_start: g.slot_start,
      status: g.status,
      home: g.home,
      away: g.away,
      court: (g.court_id && courtName.get(g.court_id)) || "No court",
    }));

  if (!courts.length || !games.length) {
    return (
      <div className="space-y-5">
        <Card className="space-y-3 p-6">
          <p className="font-semibold text-text">Nothing on the grid yet.</p>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
            <li className={courts.length ? "line-through" : ""}>Create the courts and assign each court&apos;s crew.</li>
            <li>Check the teams (3 or 4 players each, even number of teams).</li>
            <li>Generate and publish the schedule.</li>
          </ol>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/courts" className={buttonCls("secondary", "sm")}>
              Courts
            </Link>
            <Link href="/admin/schedule" className={buttonCls("primary", "sm")}>
              Schedule generator
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <OpenMissingAlerts />
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Not started" value={playable.length - live - final} />
        <Stat label="In progress" value={live} tone="live" />
        <Stat label="Final" value={final} tone="final" />
      </div>
      <RunningLateList games={lateCandidates} />
      <Section
        title="Master grid"
        action={<LiveRefresher active={anyLive(playable)} />}
      >
        <GridLegend />
        <MasterGrid grid={grid} />
        <p className="text-xs text-muted">Tap a game for details, corrections and the scorekeeper console. Times are Eastern.</p>
      </Section>
      {(grid.unplaced.some((g) => !waiting.has(g.id)) || grid.clashes.length > 0) && (
        <Section title="Needs a court or time">
          <Card className="divide-y divide-card-border">
            {[...grid.clashes, ...grid.unplaced.filter((g) => !waiting.has(g.id))].map((g) => (
              <Link key={g.id} href={`/admin/game?id=${g.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-chip">
                <span className="min-w-0 font-semibold break-words text-text">
                  {g.home} vs {g.away}
                </span>
                <span className="shrink-0 text-xs text-muted">
                  {grid.clashes.includes(g) ? "Double booked" : g.slot_start ? fmtTime(g.slot_start) : "No court/time"} ·{" "}
                  {STATUS_LABEL[g.status]}
                </span>
              </Link>
            ))}
          </Card>
        </Section>
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Overview />
    </Suspense>
  );
}

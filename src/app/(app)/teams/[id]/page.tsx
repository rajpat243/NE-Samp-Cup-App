import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card, Chip, EmptyState, SectionTitle } from "@/components/ui";
import { FanGameCard } from "@/components/fan/FanGameCard";
import { LiveRefresher } from "@/components/fan/LiveRefresher";
import { TeamStatsTable } from "@/components/fan/TeamStatsTable";
import { getTeamPage } from "@/lib/data/fan";
import { teamBadge } from "@/lib/data/fan-shape";
import { BackLink } from "@/components/BackLink";

async function Team({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Team ids are uuids; anything else can't exist.
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const team = await getTeamPage(id);
  if (!team) notFound();

  const upcoming = team.games.filter((g) => g.status !== "final");
  const results = team.games.filter((g) => g.status === "final").reverse();

  return (
    <div className="space-y-8">
      <LiveRefresher intervalMs={15_000} active={team.games.some((g) => g.status === "live" || g.status === "review")} />
      <Card className="flex items-center gap-5 p-6">
        <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-avatar text-2xl font-extrabold text-avatar-text">
          {teamBadge(team.name)}
        </span>
        <div className="min-w-0 space-y-2">
          <h1 className="text-2xl leading-tight font-bold text-text">{team.name}</h1>
          <div className="flex flex-wrap gap-2">
            <Chip>
              Record {team.record.wins}-{team.record.losses}
            </Chip>
            {team.center && <Chip>{team.center}</Chip>}
          </div>
        </div>
      </Card>

      <section>
        <SectionTitle className="mb-4">Roster</SectionTitle>
        <TeamStatsTable roster={team.roster} totals={team.totals} />
      </section>

      <section className="space-y-4">
        <SectionTitle>Schedule</SectionTitle>
        {upcoming.length === 0 ? (
          <Card>
            <EmptyState message="No upcoming games." />
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {upcoming.map((g) => (
              <FanGameCard key={g.id} g={g} />
            ))}
          </div>
        )}
      </section>

      {results.length > 0 && (
        <section className="space-y-4">
          <SectionTitle>Results</SectionTitle>
          <div className="grid gap-4 lg:grid-cols-2">
            {results.map((g) => (
              <FanGameCard key={g.id} g={g} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function TeamPage({ params }: PageProps<"/teams/[id]">) {
  return (
    <div className="space-y-4">
      <BackLink fallback="/games" />
      <Suspense
        fallback={
          <div className="space-y-6" aria-busy="true" aria-label="Loading team">
            <div className="h-32 animate-pulse rounded-3xl bg-card" />
            <div className="h-64 animate-pulse rounded-3xl bg-card" />
          </div>
        }
      >
        <Team params={params} />
      </Suspense>
    </div>
  );
}

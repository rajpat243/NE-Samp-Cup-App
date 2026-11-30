import { Suspense } from "react";
import { GamesList } from "./GamesList";
import { PageTitle } from "@/components/ui";
import { LiveRefresher } from "@/components/fan/LiveRefresher";
import { listGames } from "@/lib/data/fan";
import { getCurrentMember } from "@/lib/member";

export const metadata = { title: "Games · NE Samp Cup" };

async function Games() {
  const [games, member] = await Promise.all([listGames(), getCurrentMember()]);
  return (
    <>
      <LiveRefresher active={games.some((g) => g.status === "live" || g.status === "review")} />
      <GamesList games={games} myTeamId={member?.team?.id ?? null} />
    </>
  );
}

function GamesSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading games">
      <div className="h-14 animate-pulse rounded-full bg-chip" />
      <div className="h-20 animate-pulse rounded-3xl bg-card sm:max-w-xs" />
      <div className="h-44 animate-pulse rounded-3xl bg-card" />
      <div className="h-44 animate-pulse rounded-3xl bg-card" />
    </div>
  );
}

export default function GamesPage() {
  return (
    <div className="space-y-5">
      <PageTitle>All Games</PageTitle>
      <Suspense fallback={<GamesSkeleton />}>
        <Games />
      </Suspense>
    </div>
  );
}

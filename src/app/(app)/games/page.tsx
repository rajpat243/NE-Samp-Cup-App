import { Suspense } from "react";
import { GamesList } from "./GamesList";
import { PageTitle } from "@/components/ui";
import { LiveRefresher } from "@/components/fan/LiveRefresher";
import { listGames } from "@/lib/data/fan";
import { getCurrentMember } from "@/lib/member";

export const metadata = { title: "Games · NE Samp Cup" };

/** Admins only: opens the venue scoreboard (/tv) in a new tab for the TV laptop. */
function TvDisplayLink() {
  return (
    <a
      href="/tv"
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center justify-between gap-3 rounded-2xl border border-card-border bg-card px-4 py-3 shadow-card hover:bg-chip"
    >
      <span className="flex items-center gap-3">
        <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-navy text-card">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="4" width="20" height="13" rx="2" />
            <path d="M8 21h8M12 17v4" />
          </svg>
        </span>
        <span>
          <span className="block font-bold text-text">TV display</span>
          <span className="block text-sm text-muted">Live scores for the venue screens</span>
        </span>
      </span>
      <span aria-hidden className="text-xl text-muted">
        ↗
      </span>
    </a>
  );
}

async function Games() {
  const [games, member] = await Promise.all([listGames(), getCurrentMember()]);
  return (
    <>
      {member?.role === "admin" && <TvDisplayLink />}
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

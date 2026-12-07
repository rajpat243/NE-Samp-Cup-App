import { Suspense } from "react";
import { Bracket } from "@/components/Bracket";
import { BracketIcon } from "@/components/icons";
import { EmptyState, PageTitle } from "@/components/ui";
import { ChampionCelebration } from "@/components/fan/ChampionCelebration";
import { LiveRefresher } from "@/components/fan/LiveRefresher";
import { getBracket, getChampionTeam, listGameRows } from "@/lib/data/fan";
import { getCurrentMember } from "@/lib/member";

async function PlayoffBracket() {
  const [{ revealed, rounds, champion, result }, member, rows] = await Promise.all([
    getBracket(),
    getCurrentMember(),
    listGameRows(),
  ]);
  const isAdmin = member?.role === "admin";

  // Members never get playoff games before the reveal (row level security), so
  // this is the normal pre reveal state for everyone but admins.
  if (!rounds.length || (!revealed && !isAdmin)) {
    return (
      <EmptyState
        icon={<BracketIcon size={56} />}
        message={
          revealed
            ? "The bracket will appear here once playoff games are set."
            : "The playoff bracket reveal is coming soon. Top 16 teams make it!"
        }
      />
    );
  }

  const winners = result ? await getChampionTeam(result.teamId) : null;
  const live = rows.some((g) => g.phase === "playoff" && g.status !== "scheduled" && g.status !== "final");
  return (
    <>
      <LiveRefresher intervalMs={15_000} active={live} />
      {!revealed && (
        <p className="rounded-2xl bg-orange-soft px-4 py-3 text-center text-sm font-semibold text-orange">
          Admin preview. Members can&apos;t see the bracket until it&apos;s revealed.
        </p>
      )}
      {result && winners && <ChampionCelebration result={result} center={winners.center} players={winners.players} />}
      <Bracket rounds={rounds} champion={champion} />
    </>
  );
}

export default function PlayoffsPage() {
  return (
    <div className="space-y-6">
      <PageTitle>Playoff Bracket</PageTitle>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-card" aria-busy="true" />}>
        <PlayoffBracket />
      </Suspense>
    </div>
  );
}

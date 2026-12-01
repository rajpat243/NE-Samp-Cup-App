import { Suspense } from "react";
import { Leaderboard } from "./Leaderboard";
import { PageTitle } from "@/components/ui";
import { listLeaderSets } from "@/lib/data/fan";

async function Board() {
  return <Leaderboard sets={await listLeaderSets()} />;
}

export default function LeadersPage() {
  return (
    <div className="space-y-5">
      <PageTitle>Leaderboard</PageTitle>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-card" aria-busy="true" />}>
        <Board />
      </Suspense>
    </div>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { LiveGameView } from "@/components/live/LiveGameView";
import { EmptyState, PageTitle } from "@/components/ui";
import { loadGameBundle } from "@/lib/live/server";

export const metadata = { title: "Game · NE Samp Cup" };

async function Game({ id }: { id: string }) {
  const bundle = await loadGameBundle(id);
  if (!bundle) return <EmptyState message="This game isn't available." />;
  return <LiveGameView bundle={bundle} />;
}

function GameSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-52 animate-pulse rounded-3xl bg-card" />
      <div className="h-64 animate-pulse rounded-3xl bg-card" />
    </div>
  );
}

export default function GamePage({ params }: PageProps<"/games/[id]">) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link href="/games" className="text-sm font-semibold text-muted hover:text-text">
          ← All games
        </Link>
      </div>
      <PageTitle>Game</PageTitle>
      <Suspense fallback={<GameSkeleton />}>{params.then(({ id }) => <Game id={id} />)}</Suspense>
    </div>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { ScorekeeperConsole } from "@/components/live/ScorekeeperConsole";
import { EmptyState } from "@/components/ui";
import { loadGameBundle } from "@/lib/live/server";
import { getCurrentMember } from "@/lib/member";

export const metadata = { title: "Scoring console · NE Samp Cup" };

async function Console({ gameId }: { gameId: string }) {
  const [member, bundle] = await Promise.all([getCurrentMember(), loadGameBundle(gameId)]);
  if (!member) return <EmptyState message="Sign in to keep score." />;
  if (!bundle) return <EmptyState message="This game isn't available." />;
  const duties = bundle.officials.filter((o) => o.profileId === member.id).map((o) => o.duty);
  return <ScorekeeperConsole bundle={bundle} duties={duties} isAdmin={member.role === "admin"} />;
}

export default function ScorekeeperGamePage({ params }: PageProps<"/scorekeeper/[gameId]">) {
  return (
    <div className="space-y-3">
      <Link href="/scorekeeper" className="text-sm font-semibold text-muted hover:text-text">
        ← My games
      </Link>
      <Suspense fallback={<div className="h-72 animate-pulse rounded-3xl bg-card" aria-busy="true" />}>
        {params.then(({ gameId }) => (
          <Console gameId={gameId} />
        ))}
      </Suspense>
    </div>
  );
}

import { Suspense } from "react";
import { GameScreen } from "@/components/live/GameScreen";
import { loadGameBundle } from "@/lib/live/server";
import { getCurrentMember } from "@/lib/member";

export const metadata = { title: "Scoreboard · NE Samp Cup" };

function Message({ children }: { children: React.ReactNode }) {
  return (
    <main style={{ minHeight: "100dvh", background: "#05070d", color: "#fff", padding: 40, fontSize: 24 }}>{children}</main>
  );
}

async function Screen({ gameId }: { gameId: string }) {
  const [member, bundle] = await Promise.all([getCurrentMember(), loadGameBundle(gameId)]);
  if (!member || (member.role !== "scorekeeper" && member.role !== "admin")) {
    return <Message>Only scorekeepers and admins can open the game scoreboard.</Message>;
  }
  if (!bundle) return <Message>This game isn&apos;t available.</Message>;
  return <GameScreen bundle={bundle} />;
}

/**
 * Full screen scoreboard for one game, opened from the scorekeeper console on
 * a laptop plugged into a TV or monitor. Outside the (app) group so there's no
 * header, nav or footer. Scorekeepers and admins only (see ROLE_GATES).
 */
export default function ScoreboardPage({ params }: PageProps<"/scoreboard/[gameId]">) {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#05070d" }} />}>
      {params.then(({ gameId }) => (
        <Screen gameId={gameId} />
      ))}
    </Suspense>
  );
}

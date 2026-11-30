import { Suspense } from "react";
import { GamesList } from "./GamesList";
import { PageTitle } from "@/components/ui";
import { DEMO_GAMES } from "@/lib/demo";

export const metadata = { title: "Games · NE Samp Cup" };

// Reads ?demo=1 at request time, so it streams inside Suspense while the shell prerenders.
async function Games({ searchParams }: { searchParams: PageProps<"/games">["searchParams"] }) {
  const { demo } = await searchParams;
  return <GamesList games={demo === "1" ? DEMO_GAMES : []} dateLabel="Monday, January 18" />;
}

export default function GamesPage({ searchParams }: PageProps<"/games">) {
  return (
    <div className="space-y-5">
      <PageTitle>All Games</PageTitle>
      <Suspense fallback={<GamesList games={[]} dateLabel="" />}>
        <Games searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

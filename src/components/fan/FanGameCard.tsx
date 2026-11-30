import { GameCard } from "@/components/GameCard";
import { formatShortDate, type GameView } from "@/lib/data/fan-shape";

/** GameCard fed from a GameView, with team and game links. */
export function FanGameCard({ g, showDate = false }: { g: GameView; showDate?: boolean }) {
  const teamHref = (id: string | null) => (id ? `/teams/${id}` : undefined);
  const date = showDate && g.startsAt ? `${formatShortDate(g.startsAt)} • ` : "";
  return (
    <GameCard
      time={`${date}${g.time}`}
      court={g.court}
      status={g.status}
      detail={g.phaseLabel}
      home={{ name: g.home.name, score: g.home.score, href: teamHref(g.home.id) }}
      away={{ name: g.away.name, score: g.away.score, href: teamHref(g.away.id) }}
      href={`/games/${g.id}`}
    />
  );
}

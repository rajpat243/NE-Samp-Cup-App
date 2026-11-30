import { ChevronDownIcon } from "./icons";
import { Card, StatusBadge, type GameStatus, cn } from "./ui";

export type BoxScoreLine = { name: string; pts: number; reb: number; stl: number; blk: number; pf: number };

export type GameCardProps = {
  time: string;
  court: string;
  status: GameStatus;
  home: { name: string; score: number | null };
  away: { name: string; score: number | null };
  players?: { home: BoxScoreLine[]; away: BoxScoreLine[] };
};

function BoxScore({ team, lines }: { team: string; lines: BoxScoreLine[] }) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-sm font-bold text-navy">{team}</p>
      <div className="no-scrollbar overflow-x-auto">
        <table className="w-full min-w-[300px] text-sm">
          <thead>
            <tr className="text-left text-xs tracking-wider text-muted uppercase">
              <th className="py-1 pr-2 font-semibold">Player</th>
              {["Pts", "Reb", "Stl", "Blk", "Pf"].map((h) => (
                <th key={h} className="px-1 py-1 text-right font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.name} className="border-t border-card-border">
                <td className="py-1.5 pr-2 font-medium">{l.name}</td>
                <td className="px-1 text-right font-bold text-orange">{l.pts}</td>
                <td className="px-1 text-right">{l.reb}</td>
                <td className="px-1 text-right">{l.stl}</td>
                <td className="px-1 text-right">{l.blk}</td>
                <td className="px-1 text-right">{l.pf}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Matches the reference "All Games" card: time • court, status, home, orange score, away, collapsible box score. */
export function GameCard({ time, court, status, home, away, players }: GameCardProps) {
  const hasScore = home.score !== null && away.score !== null;
  return (
    <Card className="px-5 pt-4 pb-1 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted sm:text-base">
          {time} <span className="mx-1">•</span> {court}
        </p>
        <StatusBadge status={status} />
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-4">
        <p className="text-lg leading-tight font-bold text-navy sm:text-xl">{home.name}</p>
        <p
          className={cn(
            "text-center text-3xl font-extrabold tabular-nums sm:text-4xl",
            hasScore ? "text-orange" : "text-muted",
          )}
        >
          {hasScore ? `${home.score} - ${away.score}` : "vs"}
        </p>
        <p className="text-right text-lg leading-tight font-bold text-navy sm:text-xl">{away.name}</p>
      </div>
      {players && (
        <details className="border-t border-card-border">
          <summary className="flex cursor-pointer items-center justify-between py-3.5 font-bold text-navy">
            Players
            <ChevronDownIcon className="chevron transition-transform" size={20} />
          </summary>
          <div className="grid gap-5 pb-4 sm:grid-cols-2">
            <BoxScore team={home.name} lines={players.home} />
            <BoxScore team={away.name} lines={players.away} />
          </div>
        </details>
      )}
    </Card>
  );
}

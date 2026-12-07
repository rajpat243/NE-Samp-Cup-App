import Link from "next/link";
import { ChevronDownIcon } from "./icons";
import { RunningLateTag } from "./RunningLate";
import { sideResult, winnerSide } from "@/lib/live/derive";
import { Card, StatusBadge, resultTone, type GameStatus, cn } from "./ui";

export type BoxScoreLine = { name: string; pts: number; reb: number; stl: number; blk: number; pf: number };

export type GameCardProps = {
  time: string;
  court: string;
  status: GameStatus;
  home: { name: string; score: number | null; href?: string };
  away: { name: string; score: number | null; href?: string };
  players?: { home: BoxScoreLine[]; away: BoxScoreLine[] };
  /** Live phase such as "2nd half", shown beside the badge. */
  detail?: string | null;
  /** Adds a "Game details" row linking here. */
  href?: string;
  /** Scheduled start (ISO). An upcoming game past this time shows "Running late". */
  startsAt?: string | null;
};

function TeamName({ team, align, result }: { team: { name: string; href?: string }; align: "left" | "right"; result: "win" | "loss" | null }) {
  const cls = cn("text-lg leading-tight font-bold sm:text-xl", resultTone(result, "text-navy"), align === "right" && "text-right");
  return team.href ? (
    <Link href={team.href} className={cn(cls, "underline-offset-4 hover:underline")}>
      {team.name}
    </Link>
  ) : (
    <p className={cls}>{team.name}</p>
  );
}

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
export function GameCard({ time, court, status, home, away, players, detail, href, startsAt }: GameCardProps) {
  const hasScore = home.score !== null && away.score !== null;
  const winner = winnerSide(status, home.score, away.score);
  const homeResult = sideResult(winner, "home");
  const awayResult = sideResult(winner, "away");
  return (
    <Card className="px-5 pt-4 pb-1 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-sm text-muted sm:text-base">
            {time} <span className="mx-1">•</span> {court}
          </p>
          <RunningLateTag status={status} slotStart={startsAt} />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {detail && <span className="text-xs font-semibold text-live">{detail}</span>}
          <StatusBadge status={status} />
        </div>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-4">
        <TeamName team={home} align="left" result={homeResult} />
        <p
          className={cn(
            "text-center text-3xl font-extrabold tabular-nums sm:text-4xl",
            hasScore ? "text-orange" : "text-muted",
          )}
        >
          {hasScore ? (
            <>
              <span className={resultTone(homeResult, "")}>{home.score}</span>
              <span className={winner ? "text-muted opacity-60" : ""}> - </span>
              <span className={resultTone(awayResult, "")}>{away.score}</span>
            </>
          ) : (
            "vs"
          )}
        </p>
        <TeamName team={away} align="right" result={awayResult} />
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
      {href && (
        <Link
          href={href}
          className="flex items-center justify-between border-t border-card-border py-3.5 font-bold text-navy"
        >
          {status === "live" ? "Follow live" : status === "final" || status === "review" ? "Box score" : "Game details"}
          <ChevronDownIcon className="-rotate-90" size={20} />
        </Link>
      )}
    </Card>
  );
}

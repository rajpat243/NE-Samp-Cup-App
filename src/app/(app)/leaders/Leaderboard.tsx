"use client";

import Link from "next/link";
import { useState } from "react";
import { FilterSheet } from "@/components/FilterSheet";
import { TrophyIcon } from "@/components/icons";
import { Card, EmptyState, cn } from "@/components/ui";
import { rankLeaders, type LeaderScope, type LeaderSets, type LeaderStat } from "@/lib/data/fan-shape";

const STAT_OPTIONS = [
  { value: "pts" as const, label: "Points" },
  { value: "reb" as const, label: "Rebounds" },
  { value: "stl" as const, label: "Steals" },
  { value: "blk" as const, label: "Blocks" },
];

const SCOPE_OPTIONS = [
  { value: "regular" as const, label: "Regular season" },
  { value: "all" as const, label: "All games" },
  { value: "playoff" as const, label: "Playoffs only" },
];

const SHORT: Record<LeaderStat, string> = { pts: "PTS", reb: "REB", stl: "STL", blk: "BLK" };

/** Gold, silver, bronze ring for the top three. */
const MEDAL = ["bg-orange text-white", "bg-avatar text-avatar-text", "bg-orange-soft text-orange"];

export function Leaderboard({ sets }: { sets: LeaderSets }) {
  const [stat, setStat] = useState<LeaderStat>("pts");
  const [scope, setScope] = useState<LeaderScope>("all");
  const ranked = rankLeaders(sets[scope], stat);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:max-w-2xl sm:gap-3">
        <FilterSheet label="Stat" options={STAT_OPTIONS} value={stat} onChange={setStat} compact />
        <FilterSheet label="Games" options={SCOPE_OPTIONS} value={scope} onChange={setScope} compact />
      </div>

      {ranked.length === 0 ? (
        <EmptyState icon={<TrophyIcon size={56} />} message={scope === "playoff" ? "No playoff stats yet." : "No rankings available yet."} />
      ) : (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-[2.5rem_1fr_auto_auto] items-center gap-x-3 border-b border-card-border px-4 py-3 text-xs font-semibold tracking-wider text-muted uppercase sm:px-6">
            <span>#</span>
            <span>Player</span>
            <span className="w-8 text-right">GP</span>
            <span className="w-12 text-right">{SHORT[stat]}</span>
          </div>
          <ol>
            {ranked.map((r) => (
              <li
                key={r.playerId}
                className={cn(
                  "grid grid-cols-[2.5rem_1fr_auto_auto] items-center gap-x-3 border-b border-card-border px-4 py-3 last:border-b-0 sm:px-6",
                  r.rank <= 3 && "bg-orange-soft/40",
                )}
              >
                <span
                  className={cn(
                    "grid h-8 w-8 place-items-center rounded-full text-sm font-extrabold tabular-nums",
                    r.rank <= 3 ? MEDAL[r.rank - 1] : "text-muted",
                  )}
                >
                  {r.rank}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-bold text-text">{r.name}</span>
                  {r.teamId ? (
                    <Link href={`/teams/${r.teamId}`} className="block text-sm leading-tight break-words text-muted hover:underline">
                      {r.teamName}
                    </Link>
                  ) : null}
                </span>
                <span className="w-8 text-right text-sm text-muted tabular-nums">{r.games}</span>
                <span className="w-12 text-right text-xl font-extrabold text-orange tabular-nums">{r.value}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { FilterSheet } from "@/components/FilterSheet";
import { TrophyIcon } from "@/components/icons";
import { EmptyState } from "@/components/ui";

type Stat = "pts" | "reb" | "stl" | "blk";

const STAT_OPTIONS = [
  { value: "pts" as const, label: "Points" },
  { value: "reb" as const, label: "Rebounds" },
  { value: "stl" as const, label: "Steals" },
  { value: "blk" as const, label: "Blocks" },
];

export function Leaderboard() {
  const [stat, setStat] = useState<Stat>("pts");
  return (
    <div className="space-y-5">
      <div className="sm:max-w-xs">
        <FilterSheet label="Stat" options={STAT_OPTIONS} value={stat} onChange={setStat} />
      </div>
      <EmptyState icon={<TrophyIcon size={56} />} message="No rankings available yet." />
    </div>
  );
}

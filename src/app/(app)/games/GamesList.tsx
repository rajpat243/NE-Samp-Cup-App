"use client";

import { useState } from "react";
import { FilterSheet } from "@/components/FilterSheet";
import { GameCard, type GameCardProps } from "@/components/GameCard";
import { CalendarIcon, SearchIcon } from "@/components/icons";
import { EmptyState } from "@/components/ui";

type StatusFilter = "all" | "live" | "upcoming" | "final";

const STATUS_OPTIONS = [
  { value: "all" as const, label: "All Games" },
  { value: "live" as const, label: "Live" },
  { value: "upcoming" as const, label: "Upcoming" },
  { value: "final" as const, label: "Final" },
];

export function GamesList({ games, dateLabel }: { games: GameCardProps[]; dateLabel: string }) {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const shown = games.filter(
    (g) =>
      (status === "all" || g.status === status) &&
      (!q || `${g.home.name} ${g.away.name} ${g.court}`.toLowerCase().includes(q)),
  );

  return (
    <div className="space-y-5">
      <label className="flex items-center gap-3 rounded-full bg-field px-5 py-4">
        <SearchIcon size={22} className="text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search games..."
          className="w-full bg-transparent text-base text-text placeholder:text-muted focus:outline-none"
        />
      </label>

      <div className="grid gap-3 sm:max-w-xs">
        <FilterSheet label="Status" options={STATUS_OPTIONS} value={status} onChange={setStatus} />
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={<CalendarIcon size={48} />}
          message={games.length ? "No games match these filters." : "No games scheduled yet."}
        />
      ) : (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-navy">{dateLabel}</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {shown.map((g) => (
              <GameCard key={`${g.time}-${g.court}`} {...g} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

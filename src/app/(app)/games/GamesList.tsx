"use client";

import { FilterSheet } from "@/components/FilterSheet";
import { CalendarIcon, SearchIcon } from "@/components/icons";
import { EmptyState, cn } from "@/components/ui";
import { FanGameCard } from "@/components/fan/FanGameCard";
import { useLiveScores } from "@/components/fan/useLiveScores";
import { useScrollMemory, useSessionState } from "@/components/fan/usePageMemory";
import { filterGames, sectionGames, type GameView, type StatusFilter } from "@/lib/data/fan-shape";

const STATUS_OPTIONS = [
  { value: "all" as const, label: "All Games" },
  { value: "live" as const, label: "Live" },
  { value: "upcoming" as const, label: "Upcoming" },
  { value: "final" as const, label: "Final" },
];

export function GamesList({ games, myTeamId }: { games: GameView[]; myTeamId: string | null }) {
  // Filters and scroll position survive opening a game and coming back.
  const [status, setStatus] = useSessionState<StatusFilter>("games:status", "all");
  const [query, setQuery] = useSessionState("games:query", "");
  const [mine, setMine] = useSessionState("games:mine", false);
  const live = useLiveScores(games);
  useScrollMemory("games:scroll", true);

  const shown = filterGames(live, { status, query, teamId: mine ? myTeamId : null });
  const sections = sectionGames(shown);
  const groups = [
    { key: "live", title: "Live now", games: sections.live },
    { key: "upcoming", title: "Upcoming", games: sections.upcoming },
    { key: "final", title: "Results", games: sections.final },
  ].filter((g) => g.games.length);

  return (
    <div className="space-y-5">
      <label className="flex items-center gap-3 rounded-full bg-field px-5 py-4">
        <SearchIcon size={22} className="text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search teams or courts..."
          aria-label="Search games"
          className="w-full bg-transparent text-base text-text placeholder:text-muted focus:outline-none"
        />
      </label>

      <div className="flex flex-wrap items-stretch gap-3">
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <FilterSheet label="Status" options={STATUS_OPTIONS} value={status} onChange={setStatus} />
        </div>
        {myTeamId && (
          <button
            type="button"
            aria-pressed={mine}
            onClick={() => setMine((m) => !m)}
            className={cn(
              "rounded-3xl border-2 px-5 font-semibold transition-colors",
              mine ? "border-orange bg-orange-soft text-orange" : "border-card-border bg-card text-text",
            )}
          >
            My games
          </button>
        )}
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<CalendarIcon size={48} />}
          message={games.length ? "No games match these filters." : "No games scheduled yet."}
        />
      ) : (
        groups.map((group) => (
          <section key={group.key} className="space-y-4">
            <h2 className="flex items-center gap-2 text-2xl font-bold text-navy">
              {group.key === "live" && <span aria-hidden className="h-2.5 w-2.5 animate-pulse rounded-full bg-live" />}
              {group.title}
            </h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {group.games.map((g) => (
                <FanGameCard key={g.id} g={g} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

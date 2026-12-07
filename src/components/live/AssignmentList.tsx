"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, cn, EmptyState, resultTone, SectionTitle, StatusBadge } from "@/components/ui";
import { SearchIcon } from "@/components/icons";
import { RunningLateTag } from "@/components/RunningLate";
import { cardStatus, formatSlotTime, groupAssignments, periodLabel, sideResult, winnerSide } from "@/lib/live/derive";
import type { AssignmentGame } from "@/lib/live/server";
import type { Duty } from "@/lib/live/types";

/** Stats and clock seats are one scorekeeper role; the keepers split the work in the app. */
const ROLE_OF: Record<Duty, "Referee" | "Scorekeeper"> = { ref: "Referee", stats: "Scorekeeper", clock: "Scorekeeper" };

function AssignmentCard({ g, href }: { g: AssignmentGame; href: string }) {
  const crew = (["Scorekeeper", "Referee"] as const)
    .map((role) => ({ role, names: g.officials.filter((o) => ROLE_OF[o.duty] === role).map((o) => o.name) }))
    .filter((x) => x.names.length);
  const myRoles = [...new Set(g.myDuties.map((d) => ROLE_OF[d]))];
  const winner = winnerSide(g.status, g.home_score, g.away_score);
  const hr = sideResult(winner, "home");
  const ar = sideResult(winner, "away");
  return (
    <Link href={href} className="block">
      <Card className="px-5 py-4 transition hover:border-orange/50">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm text-muted">
              {formatSlotTime(g.slot_start) || "Time TBD"} <span className="mx-1">•</span> {g.court ?? "Court TBD"}
            </p>
            <RunningLateTag status={g.status} slotStart={g.slot_start} />
          </div>
          <StatusBadge status={cardStatus(g.status)} />
        </div>
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <p className={cn("font-bold leading-tight", resultTone(hr, "text-navy"))}>
            {g.homeName ?? "TBD"}
          </p>
          <p className="text-2xl font-extrabold text-orange tabular-nums">
            {g.status === "scheduled" ? (
              "vs"
            ) : (
              <>
                <span className={resultTone(hr, "")}>{g.home_score}</span> - <span className={resultTone(ar, "")}>{g.away_score}</span>
              </>
            )}
          </p>
          <p className={cn("text-right font-bold leading-tight", resultTone(ar, "text-navy"))}>
            {g.awayName ?? "TBD"}
          </p>
        </div>
        {g.status !== "scheduled" && g.status !== "final" && (
          <p className="mt-1 text-center text-xs font-semibold text-muted uppercase">{periodLabel(g.status, g.period)}</p>
        )}
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-card-border pt-3 text-xs">
          {myRoles.map((r) => (
            <span key={r} className="rounded-full bg-orange-soft px-2.5 py-1 font-bold text-orange">
              You: {r}
            </span>
          ))}
          {crew.map(({ role, names }) => (
            <span key={role} className="rounded-full bg-chip px-2.5 py-1 font-semibold text-chip-text">
              {role}s: {names.join(", ")}
            </span>
          ))}
        </div>
      </Card>
    </Link>
  );
}

/** "{id}" in `hrefTemplate` is replaced with the game id. */
export function AssignmentList({
  games,
  hrefTemplate,
  emptyMessage,
  searchable = false,
}: {
  games: AssignmentGame[];
  hrefTemplate: string;
  emptyMessage: string;
  /** Shows a search box (team name or court), for admins who see every game. */
  searchable?: boolean;
}) {
  const [query, setQuery] = useState("");
  if (!games.length) return <EmptyState message={emptyMessage} />;
  const q = query.trim().toLowerCase();
  const shown = q
    ? games.filter((g) => [g.homeName, g.awayName, g.court].some((t) => t?.toLowerCase().includes(q)))
    : games;
  const groups = groupAssignments(shown);
  const sections: [string, AssignmentGame[]][] = [
    ["In progress", groups.current],
    ["Upcoming", groups.upcoming],
    ["Previous", groups.past],
  ];
  return (
    <div className="space-y-6">
      {searchable && (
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
      )}
      {q && !shown.length && <EmptyState message={`No games match "${query.trim()}".`} />}
      {sections
        .filter(([, list]) => list.length)
        .map(([title, list]) => (
          <section key={title} className="space-y-3">
            <SectionTitle>{title}</SectionTitle>
            {list.map((g) => (
              <AssignmentCard key={g.id} g={g} href={hrefTemplate.replace("{id}", g.id)} />
            ))}
          </section>
        ))}
    </div>
  );
}

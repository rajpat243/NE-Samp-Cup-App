"use client";

import Link from "next/link";
import { useNowEvery } from "@/components/RunningLate";
import { cn } from "@/components/ui";
import { isRunningLate, sideResult, winnerSide } from "@/lib/live/derive";
import type { Grid, GridGame } from "@/app/(app)/admin/_lib/grid";
import { toneOf } from "@/app/(app)/admin/_lib/grid";
import { fmtTime } from "@/app/(app)/admin/_lib/time";
import { STATUS_LABEL, teamAbbr } from "./shared";

const toneCls = {
  upcoming: "border-card-border bg-chip text-text",
  live: "border-live bg-live-soft text-text ring-1 ring-live",
  final: "border-orange/40 bg-orange-soft text-text",
  late: "border-late bg-late-soft text-text ring-1 ring-late",
} as const;

function Cell({ g, late }: { g: GridGame; late: boolean }) {
  const tone = toneOf(g.status);
  const showScore = tone !== "upcoming";
  const winner = winnerSide(g.status, g.home_score, g.away_score);
  const dull = (side: "home" | "away") => (sideResult(winner, side) === "loss" ? "font-semibold text-muted opacity-60" : "");
  return (
    <Link
      href={`/admin/game?id=${g.id}`}
      title={`${g.home} vs ${g.away} · ${STATUS_LABEL[g.status] ?? g.status}`}
      className={cn("block h-full rounded-xl border px-2.5 py-2 text-left transition hover:brightness-95", toneCls[late ? "late" : tone])}
    >
      <span className="flex items-center justify-between gap-1 text-[10px] font-bold tracking-wide uppercase">
        <span className={cn(late ? "text-late" : tone === "live" ? "text-live" : tone === "final" ? "text-orange" : "text-muted")}>
          {late ? "Running late" : (STATUS_LABEL[g.status] ?? g.status)}
        </span>
        {g.phase === "playoff" && <span className="text-navy">PO</span>}
      </span>
      <span className={cn("mt-1 flex items-center justify-between gap-2 text-sm font-bold", dull("home"))}>
        <span className="truncate">{teamAbbr(g.home)}</span>
        {showScore && <span className="tabular-nums">{g.home_score}</span>}
      </span>
      <span className={cn("flex items-center justify-between gap-2 text-sm font-bold", dull("away"))}>
        <span className="truncate">{teamAbbr(g.away)}</span>
        {showScore && <span className="tabular-nums">{g.away_score}</span>}
      </span>
    </Link>
  );
}

/** Courts down the side, time slots across. Scrolls sideways on phones; the court column stays put. */
export function MasterGrid({ grid }: { grid: Grid }) {
  const now = useNowEvery();
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
      <table className="border-separate border-spacing-1.5">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-bg px-1 text-left text-xs font-bold tracking-wide text-muted uppercase">
              Court
            </th>
            {grid.slots.map((s) => (
              <th key={s} className="min-w-28 px-1 text-left text-xs font-bold whitespace-nowrap text-muted">
                {fmtTime(s)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.rows.map((row) => (
            <tr key={row.court.id}>
              <th
                scope="row"
                className="sticky left-0 z-10 bg-bg pr-2 text-left text-sm font-bold whitespace-nowrap text-navy"
              >
                {row.court.name}
              </th>
              {row.cells.map((g, i) => (
                <td key={i} className="h-[76px] min-w-28 align-top">
                  {g ? <Cell g={g} late={now !== null && isRunningLate(g, now)} /> : <div className="h-full rounded-xl border border-dashed border-card-border" />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function GridLegend() {
  return (
    <div className="flex flex-wrap gap-3 text-xs font-semibold text-muted">
      {(
        [
          ["upcoming", "Not started"],
          ["live", "In progress"],
          ["final", "Final"],
          ["late", "Running late"],
        ] as const
      ).map(([t, label]) => (
        <span key={t} className="inline-flex items-center gap-1.5">
          <span className={cn("h-3 w-3 rounded border", toneCls[t])} />
          {label}
        </span>
      ))}
    </div>
  );
}

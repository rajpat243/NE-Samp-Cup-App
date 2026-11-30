import Link from "next/link";
import { cn } from "@/components/ui";
import type { Grid, GridGame } from "@/app/(app)/admin/_lib/grid";
import { toneOf } from "@/app/(app)/admin/_lib/grid";
import { fmtTime } from "@/app/(app)/admin/_lib/time";
import { STATUS_LABEL, teamAbbr } from "./shared";

const toneCls = {
  upcoming: "border-card-border bg-chip text-text",
  live: "border-live bg-live-soft text-text ring-1 ring-live",
  final: "border-orange/40 bg-orange-soft text-text",
} as const;

function Cell({ g }: { g: GridGame }) {
  const tone = toneOf(g.status);
  const showScore = tone !== "upcoming";
  return (
    <Link
      href={`/admin/game?id=${g.id}`}
      title={`${g.home} vs ${g.away} · ${STATUS_LABEL[g.status] ?? g.status}`}
      className={cn("block h-full rounded-xl border px-2.5 py-2 text-left transition hover:brightness-95", toneCls[tone])}
    >
      <span className="flex items-center justify-between gap-1 text-[10px] font-bold tracking-wide uppercase">
        <span className={cn(tone === "live" ? "text-live" : tone === "final" ? "text-orange" : "text-muted")}>
          {STATUS_LABEL[g.status] ?? g.status}
        </span>
        {g.phase === "playoff" && <span className="text-navy">PO</span>}
      </span>
      <span className="mt-1 flex items-center justify-between gap-2 text-sm font-bold">
        <span className="truncate">{teamAbbr(g.home)}</span>
        {showScore && <span className="tabular-nums">{g.home_score}</span>}
      </span>
      <span className="flex items-center justify-between gap-2 text-sm font-bold">
        <span className="truncate">{teamAbbr(g.away)}</span>
        {showScore && <span className="tabular-nums">{g.away_score}</span>}
      </span>
    </Link>
  );
}

/** Courts down the side, time slots across. Scrolls sideways on phones; the court column stays put. */
export function MasterGrid({ grid }: { grid: Grid }) {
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
                  {g ? <Cell g={g} /> : <div className="h-full rounded-xl border border-dashed border-card-border" />}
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

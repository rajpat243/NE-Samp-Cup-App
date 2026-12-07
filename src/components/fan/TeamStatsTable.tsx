import { Card } from "@/components/ui";

export type StatLine = { games?: number; pts: number; reb: number; stl: number; blk: number; pf: number };
export type RosterStatLine = StatLine & { playerId: string; name: string };

const COLS = ["GP", "PTS", "REB", "STL", "BLK", "PF"] as const;

function StatCells({ r, bold }: { r: StatLine; bold?: boolean }) {
  const cell = "px-2 py-2.5 text-right tabular-nums";
  const weight = bold ? "font-bold" : "";
  return (
    <>
      <td className={`${cell} text-muted`}>{r.games ?? ""}</td>
      <td className={`${cell} font-bold text-orange`}>{r.pts}</td>
      <td className={`${cell} ${weight}`}>{r.reb}</td>
      <td className={`${cell} ${weight}`}>{r.stl}</td>
      <td className={`${cell} ${weight}`}>{r.blk}</td>
      <td className={`${cell} ${weight} pr-4 sm:pr-6`}>{r.pf}</td>
    </>
  );
}

/**
 * Tournament box score for a team: every player's totals across all their
 * games (regular season and playoffs) plus a team row. Scrolls sideways on
 * narrow phones instead of squeezing names.
 */
export function TeamStatsTable({ roster, totals, bare = false }: { roster: RosterStatLine[]; totals: StatLine; bare?: boolean }) {
  const table = (
      <div className="no-scrollbar overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="border-b border-card-border text-xs tracking-wider text-muted uppercase">
              <th className="py-3 pr-2 pl-4 text-left font-semibold sm:pl-6">Player</th>
              {COLS.map((c) => (
                <th key={c} className="px-2 py-3 text-right font-semibold last:pr-4 sm:last:pr-6">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {roster.map((r) => (
              <tr key={r.playerId} className="border-b border-card-border">
                <td className="py-2.5 pr-2 pl-4 font-semibold text-text sm:pl-6">{r.name}</td>
                <StatCells r={r} />
              </tr>
            ))}
            <tr className="bg-chip/60">
              <td className="py-2.5 pr-2 pl-4 font-bold text-navy sm:pl-6">Team</td>
              <StatCells r={totals} bold />
            </tr>
          </tbody>
        </table>
      </div>
  );
  // bare: no card of its own, for dropping inside another card.
  return bare ? table : <Card className="overflow-hidden">{table}</Card>;
}

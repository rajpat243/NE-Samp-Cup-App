import { findConflicts, type ScheduledGame } from "../../../../lib/tournament/schedule";

export type PreviewGame = Pick<ScheduledGame, "round" | "slot" | "court" | "homeTeamId" | "awayTeamId"> & {
  startsAt: string;
};

export type GameInsert = {
  phase: "regular";
  round: number;
  court_id: number;
  slot_start: string;
  home_team_id: string;
  away_team_id: string;
};

/**
 * Turns a generator preview (court as a 0 based index) into rows for the
 * games table, using the real court ids in display order. Throws if the
 * preview no longer fits the courts or has a conflict.
 */
export function toGameRows(preview: PreviewGame[], courtIds: number[], teamIds: string[]): GameInsert[] {
  if (!preview.length) throw new Error("Nothing to publish. Generate a preview first.");
  const known = new Set(teamIds);
  const conflicts = findConflicts(preview);
  if (conflicts.length) throw new Error(`The preview has conflicts: ${conflicts[0].message}`);
  return preview.map((g) => {
    const courtId = courtIds[g.court];
    if (courtId === undefined) throw new Error(`Court ${g.court + 1} doesn't exist any more. Regenerate the preview.`);
    if (!known.has(g.homeTeamId) || !known.has(g.awayTeamId)) {
      throw new Error("A team in the preview was removed. Regenerate the preview.");
    }
    if (Number.isNaN(new Date(g.startsAt).getTime())) throw new Error("A preview game has no valid start time.");
    return {
      phase: "regular",
      round: g.round,
      court_id: courtId,
      slot_start: new Date(g.startsAt).toISOString(),
      home_team_id: g.homeTeamId,
      away_team_id: g.awayTeamId,
    };
  });
}

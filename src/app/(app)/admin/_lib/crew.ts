/** Every court that hosts games needs at least this crew. A lone scorekeeper runs stats and the clock. */
export const MIN_REFS = 1;
export const MIN_KEEPERS = 1;

type Court = { id: number; name: string };
type Crew = { court_id: number; duty: "ref" | "stats" | "clock" };

/** Courts (among `courtIds`) that are missing a referee or a scorekeeper, as readable messages. */
export function crewGaps(courts: Court[], crew: Crew[], courtIds: number[]): string[] {
  const gaps: string[] = [];
  for (const id of courtIds) {
    const name = courts.find((c) => c.id === id)?.name ?? `Court ${id}`;
    const on = crew.filter((x) => x.court_id === id);
    const refs = on.filter((x) => x.duty === "ref").length;
    const keepers = on.filter((x) => x.duty !== "ref").length;
    const missing = [refs < MIN_REFS && "a referee", keepers < MIN_KEEPERS && "a scorekeeper"].filter(Boolean);
    if (missing.length) gaps.push(`${name} needs ${missing.join(" and ")}.`);
  }
  return gaps;
}

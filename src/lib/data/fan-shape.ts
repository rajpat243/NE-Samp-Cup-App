/**
 * Pure helpers that turn database rows into what the member facing pages show.
 * No Supabase imports here, so everything is unit tested.
 */
import { seedOrder } from "@/lib/tournament/playoffs";
import type { BracketRoundView, BracketTeam } from "@/components/Bracket";

/** The tournament runs in New England; every time is shown in Eastern time. */
export const TOURNAMENT_TZ = "America/New_York";

export type DbStatus =
  | "scheduled"
  | "shootaround"
  | "half1"
  | "halftime"
  | "half2"
  | "ot_shootaround"
  | "overtime"
  | "review"
  | "final";

/** "review": play is over and the keepers are confirming the final score. */
export type UiStatus = "live" | "review" | "upcoming" | "final";

export type TeamRef = { id: string; name: string } | null;

/** One games row with its court and both teams embedded. */
export type GameRow = {
  id: string;
  phase: "regular" | "playoff";
  round: number | null;
  bracket_round: number | null;
  bracket_index: number | null;
  status: DbStatus;
  period: number;
  slot_start: string | null;
  home_score: number;
  away_score: number;
  home_team_id: string | null;
  away_team_id: string | null;
  court: { name: string } | null;
  home: TeamRef;
  away: TeamRef;
};

export type GameView = {
  id: string;
  phase: "regular" | "playoff";
  status: UiStatus;
  /** "Halftime", "2nd half", "OT 2"... only while live */
  phaseLabel: string | null;
  startsAt: string | null;
  dateKey: string;
  dateLabel: string;
  time: string;
  court: string;
  home: { id: string | null; name: string; score: number | null };
  away: { id: string | null; name: string; score: number | null };
};

export function uiStatus(s: DbStatus): UiStatus {
  if (s === "scheduled") return "upcoming";
  if (s === "final") return "final";
  if (s === "review") return "review";
  return "live";
}

export function phaseLabel(s: DbStatus, period: number): string | null {
  switch (s) {
    case "shootaround":
      return "Shoot around";
    case "half1":
      return "1st half";
    case "halftime":
      return "Halftime";
    case "half2":
      return "2nd half";
    case "ot_shootaround":
      return "OT shoot around";
    case "overtime":
      return period > 3 ? `OT ${period - 2}` : "Overtime";
    case "review":
      return "Final review";
    default:
      return null;
  }
}

const dateKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TOURNAMENT_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const dateLabelFmt = new Intl.DateTimeFormat("en-US", { timeZone: TOURNAMENT_TZ, weekday: "long", month: "long", day: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: TOURNAMENT_TZ, hour: "numeric", minute: "2-digit" });

export function formatTime(iso: string | null): string {
  return iso ? timeFmt.format(new Date(iso)) : "Time TBD";
}

export function toGameView(g: GameRow): GameView {
  const status = uiStatus(g.status);
  const hasScore = status !== "upcoming";
  return {
    id: g.id,
    phase: g.phase,
    status,
    phaseLabel: status === "live" ? phaseLabel(g.status, g.period) : null,
    startsAt: g.slot_start,
    dateKey: g.slot_start ? dateKeyFmt.format(new Date(g.slot_start)) : "tbd",
    dateLabel: g.slot_start ? dateLabelFmt.format(new Date(g.slot_start)) : "Time to be announced",
    time: formatTime(g.slot_start),
    court: g.court?.name ?? "Court TBD",
    home: { id: g.home?.id ?? g.home_team_id, name: g.home?.name ?? "TBD", score: hasScore ? g.home_score : null },
    away: { id: g.away?.id ?? g.away_team_id, name: g.away?.name ?? "TBD", score: hasScore ? g.away_score : null },
  };
}

/** Earliest first; games with no time go last. Ties broken by court name. */
export function sortGames<T extends { startsAt: string | null; court: string }>(games: T[]): T[] {
  return [...games].sort((a, b) => {
    if (a.startsAt === b.startsAt) return a.court.localeCompare(b.court, undefined, { numeric: true });
    if (!a.startsAt) return 1;
    if (!b.startsAt) return -1;
    return a.startsAt < b.startsAt ? -1 : 1;
  });
}

export function groupByDate(games: GameView[]): { dateKey: string; dateLabel: string; games: GameView[] }[] {
  const groups = new Map<string, { dateKey: string; dateLabel: string; games: GameView[] }>();
  for (const g of sortGames(games)) {
    const group = groups.get(g.dateKey) ?? { dateKey: g.dateKey, dateLabel: g.dateLabel, games: [] };
    group.games.push(g);
    groups.set(g.dateKey, group);
  }
  return [...groups.values()];
}

export type StatusFilter = "all" | UiStatus;

export function filterGames(
  games: GameView[],
  { status, query, teamId }: { status: StatusFilter; query: string; teamId?: string | null },
): GameView[] {
  const q = query.trim().toLowerCase();
  return games.filter(
    (g) =>
      (status === "all" || g.status === status || (status === "live" && g.status === "review")) &&
      (!teamId || g.home.id === teamId || g.away.id === teamId) &&
      (!q || `${g.home.name} ${g.away.name} ${g.court}`.toLowerCase().includes(q)),
  );
}

/** Wins and losses from final regular season games. Final games are never tied (overtime). */
export function teamRecord(teamId: string, games: Pick<GameView, "phase" | "status" | "home" | "away">[]) {
  let wins = 0;
  let losses = 0;
  for (const g of games) {
    if (g.phase !== "regular" || g.status !== "final") continue;
    const isHome = g.home.id === teamId;
    if (!isHome && g.away.id !== teamId) continue;
    const mine = (isHome ? g.home.score : g.away.score) ?? 0;
    const theirs = (isHome ? g.away.score : g.home.score) ?? 0;
    if (mine > theirs) wins++;
    else if (theirs > mine) losses++;
  }
  return { wins, losses };
}

/** "Hartford Team 1" -> "HT1" */
export function teamBadge(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => (/^\d+$/.test(w) ? w : w.charAt(0)))
      .join("")
      .toUpperCase()
      .slice(0, 4) || "?"
  );
}

// ---------- Leaderboard ----------

export type LeaderStat = "pts" | "reb" | "stl" | "blk";
export type LeaderRow = {
  playerId: string;
  name: string;
  teamId: string | null;
  teamName: string;
  games: number;
  pts: number;
  reb: number;
  stl: number;
  blk: number;
};
export type LeaderScope = "regular" | "all" | "playoff";
export type LeaderSets = Record<LeaderScope, LeaderRow[]>;
export type PlayerGameRow = { game_id: string; player_id: string; team_id: string | null; pts: number; reb: number; stl: number; blk: number };

/**
 * Per game stat lines summed per player, three ways: regular season only,
 * regular season plus playoffs, playoffs only. `phaseOf` maps a game id to its
 * phase; lines for games the viewer can't see (unknown phase) are skipped.
 */
export function leaderSets(
  lines: PlayerGameRow[],
  phaseOf: Map<string, "regular" | "playoff">,
  names: Map<string, string>,
  teamNames: Map<string, string>,
): LeaderSets {
  const build = (keep: (phase: "regular" | "playoff") => boolean): LeaderRow[] => {
    const byPlayer = new Map<string, LeaderRow>();
    const gamesOf = new Map<string, Set<string>>();
    for (const l of lines) {
      const phase = phaseOf.get(l.game_id);
      if (!phase || !keep(phase)) continue;
      const row = byPlayer.get(l.player_id) ?? {
        playerId: l.player_id,
        name: names.get(l.player_id) ?? "Player",
        teamId: l.team_id,
        teamName: (l.team_id && teamNames.get(l.team_id)) || "",
        games: 0,
        pts: 0,
        reb: 0,
        stl: 0,
        blk: 0,
      };
      const ids = gamesOf.get(l.player_id) ?? new Set<string>();
      ids.add(l.game_id);
      gamesOf.set(l.player_id, ids);
      row.games = ids.size;
      row.pts += l.pts;
      row.reb += l.reb;
      row.stl += l.stl;
      row.blk += l.blk;
      byPlayer.set(l.player_id, row);
    }
    return [...byPlayer.values()];
  };
  return { regular: build((p) => p === "regular"), all: build(() => true), playoff: build((p) => p === "playoff") };
}

export type RankedLeader = LeaderRow & { rank: number; value: number };

/**
 * Highest first. Equal values share a rank (1, 2, 2, 4). Players with zero of
 * the stat are left out so the board isn't padded with zeros.
 */
export function rankLeaders(rows: LeaderRow[], stat: LeaderStat, limit = 50): RankedLeader[] {
  const sorted = rows
    .filter((r) => r[stat] > 0)
    .sort((a, b) => b[stat] - a[stat] || a.games - b.games || a.name.localeCompare(b.name));
  const out: RankedLeader[] = [];
  sorted.forEach((r, i) => {
    const prev = out[i - 1];
    const rank = prev && prev.value === r[stat] ? prev.rank : i + 1;
    out.push({ ...r, value: r[stat], rank });
  });
  return out.slice(0, limit);
}

/** "Dhruv Patel" -> "Dhruv P." for tight tables */
export function shortName(first: string, last: string): string {
  const l = last.trim();
  return l ? `${first.trim()} ${l.charAt(0).toUpperCase()}.` : first.trim();
}

// ---------- Bracket ----------

export function roundTitle(round: number, totalRounds: number): string {
  const fromEnd = totalRounds - round;
  if (fromEnd === 0) return "Final";
  if (fromEnd === 1) return "Semifinals";
  if (fromEnd === 2) return "Quarterfinals";
  return `Round ${round}`;
}

export const BYE: BracketTeam = { name: "Bye", abbr: "BYE", seed: 0, score: null };

/**
 * Builds bracket columns from playoff games. Seeds come from first round
 * positions (the admin generator places teams with the standard 1 v 16 order),
 * and follow each team into later rounds. A first round game with only one
 * team is a bye: that team advances.
 */
/** The championship game once it is final: who won, who they beat, and the score. */
export type ChampionResult = {
  gameId: string;
  teamId: string;
  name: string;
  seed: number;
  score: number;
  opponent: string;
  opponentScore: number;
};

export function bracketFromGames(games: GameRow[]): {
  rounds: BracketRoundView[];
  champion: BracketTeam | null;
  decided: boolean;
  result: ChampionResult | null;
} {
  const playoff = games.filter((g) => g.phase === "playoff" && g.bracket_round != null && g.bracket_index != null);
  if (!playoff.length) return { rounds: [], champion: null, decided: false, result: null };

  const firstRound = playoff.filter((g) => g.bracket_round === 1);
  const maxIndex = Math.max(...firstRound.map((g) => g.bracket_index ?? 0), 0);
  let size = 2;
  while (size < (maxIndex + 1) * 2) size *= 2;
  const totalRounds = Math.max(Math.log2(size), ...playoff.map((g) => g.bracket_round ?? 1));
  const order = seedOrder(2 ** totalRounds);

  const seedOf = new Map<string, number>();
  for (const g of firstRound) {
    const i = g.bracket_index ?? 0;
    if (g.home?.id) seedOf.set(g.home.id, order[2 * i]);
    if (g.away?.id) seedOf.set(g.away.id, order[2 * i + 1]);
  }

  const toTeam = (t: TeamRef, score: number | null): BracketTeam | null =>
    t ? { name: t.name, abbr: teamBadge(t.name), seed: seedOf.get(t.id) ?? 0, score } : null;

  const rounds: BracketRoundView[] = [];
  let champion: BracketTeam | null = null;
  let result: ChampionResult | null = null;
  for (let r = 1; r <= totalRounds; r++) {
    const count = 2 ** (totalRounds - r);
    const matches = Array.from({ length: count }, (_, i) => {
      const g = playoff.find((x) => x.bracket_round === r && x.bracket_index === i);
      if (!g) return { top: null, bottom: null };
      const done = g.status === "final";
      const started = g.status !== "scheduled";
      const top = toTeam(g.home, started ? g.home_score : null);
      const bottom = toTeam(g.away, started ? g.away_score : null);
      const isBye = r === 1 && (!top || !bottom) && (top || bottom);
      const winner: "top" | "bottom" | undefined = isBye
        ? top
          ? "top"
          : "bottom"
        : done && top && bottom && g.home_score !== g.away_score
          ? g.home_score > g.away_score
            ? "top"
            : "bottom"
          : undefined;
      if (r === totalRounds && winner && !isBye && top && bottom && g.home && g.away) {
        const homeWon = winner === "top";
        champion = homeWon ? top : bottom;
        result = {
          gameId: g.id,
          teamId: homeWon ? g.home.id : g.away.id,
          name: champion.name,
          seed: champion.seed,
          score: homeWon ? g.home_score : g.away_score,
          opponent: homeWon ? g.away.name : g.home.name,
          opponentScore: homeWon ? g.away_score : g.home_score,
        };
      }
      return {
        top: isBye && !top ? BYE : top,
        bottom: isBye && !bottom ? BYE : bottom,
        court: g.court?.name,
        time: g.slot_start ? formatTime(g.slot_start) : undefined,
        winner,
        // Only real matchups open a game page; byes and empty slots don't.
        gameId: top && bottom && !isBye ? g.id : undefined,
        status: top && bottom && !isBye ? uiStatus(g.status) : undefined,
      };
    });
    rounds.push({ title: roundTitle(r, totalRounds), matches });
  }
  return { rounds, champion, decided: champion !== null, result };
}

// ---------- Admin edited text (event schedule, food menu) ----------

export type ContentBlock =
  | { kind: "heading"; text: string }
  | { kind: "bullets"; items: string[] }
  | { kind: "para"; text: string };

/**
 * Tiny markdown subset: "# " or "## " headings, "- " / "* " bullets, blank
 * lines between paragraphs. Inline **bold** is handled at render time.
 */
export function parseContent(text: string): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const heading = /^#{1,3}\s+(.*)$/.exec(line);
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const last = blocks[blocks.length - 1];
    if (heading) blocks.push({ kind: "heading", text: heading[1] });
    else if (bullet) {
      if (last?.kind === "bullets") last.items.push(bullet[1]);
      else blocks.push({ kind: "bullets", items: [bullet[1]] });
    } else blocks.push({ kind: "para", text: line });
  }
  return blocks;
}

/** Splits "a **b** c" into alternating plain and bold pieces. */
export function splitBold(text: string): { text: string; bold: boolean }[] {
  const parts: { text: string; bold: boolean }[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), bold: false });
    parts.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), bold: false });
  return parts;
}

// ---------- Announcements ----------

export type AnnouncementView = { id: string; title: string; body: string; createdAt: string; when: string };

export function latestUndismissed(list: AnnouncementView[], dismissed: Set<string>): AnnouncementView | null {
  return [...list].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).find((a) => !dismissed.has(a.id)) ?? null;
}

// ---------- Timeline (event schedule, food menu) ----------

export type TimelineStop = { time: string; title: string; items: string[] };

const TIME = String.raw`\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm)?(?:\s*[-–]\s*\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm)?)?`;
const LEADING_TIME = new RegExp(`^(${TIME})\\s*(?:[|·–-]\\s*)?(.+)$`);
const TRAILING_TIME = new RegExp(`^(.+?)\\s*[|·–-]\\s*(${TIME})$`);
const looksLikeTime = (t: string) => /\d/.test(t) && (/(am|pm)/i.test(t) || /:\d{2}/.test(t));

/**
 * Reads admin text as a timeline when its lines carry times:
 *   "10:00 AM | Tip off"            -> stop at 10:00 AM
 *   "## Lunch | 12:00 PM" + "- Dal" -> stop "Lunch" at 12:00 PM with items
 * Returns null when no line has a time, so plain text keeps the simple layout.
 */
export function parseTimeline(text: string): TimelineStop[] | null {
  const stops: TimelineStop[] = [];
  let timed = 0;
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    let line = raw.trim();
    if (!line) continue;
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    if (bullet) {
      const last = stops[stops.length - 1];
      if (last) last.items.push(bullet[1]);
      else stops.push({ time: "", title: "", items: [bullet[1]] });
      continue;
    }
    line = line.replace(/^#{1,3}\s+/, "");
    const lead = LEADING_TIME.exec(line);
    const trail = TRAILING_TIME.exec(line);
    if (lead && looksLikeTime(lead[1])) {
      stops.push({ time: lead[1].trim(), title: lead[2].trim(), items: [] });
      timed++;
    } else if (trail && looksLikeTime(trail[2])) {
      stops.push({ time: trail[2].trim(), title: trail[1].trim(), items: [] });
      timed++;
    } else {
      stops.push({ time: "", title: line, items: [] });
    }
  }
  return timed ? stops : null;
}

// ---------- Live score updates on list pages ----------

export type LiveRow = { id: string; status: DbStatus; period: number; home_score: number; away_score: number };

/** Applies a fresh status and score from the database to a game card's view. */
export function applyLiveRow(view: GameView, row: LiveRow): GameView {
  const status = uiStatus(row.status);
  const hasScore = status !== "upcoming";
  return {
    ...view,
    status,
    phaseLabel: status === "live" ? phaseLabel(row.status, row.period) : null,
    home: { ...view.home, score: hasScore ? row.home_score : null },
    away: { ...view.away, score: hasScore ? row.away_score : null },
  };
}

/** Games page order: live (and under review) first, then upcoming soonest first, then results newest first. */
export function sectionGames(games: GameView[]) {
  const sorted = sortGames(games);
  return {
    live: sorted.filter((g) => g.status === "live" || g.status === "review"),
    upcoming: sorted.filter((g) => g.status === "upcoming"),
    final: sorted.filter((g) => g.status === "final").reverse(),
  };
}

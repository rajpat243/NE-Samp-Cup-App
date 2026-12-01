import Link from "next/link";
import { Avatar, cn } from "./ui";
import { ChevronDownIcon, TrophyIcon } from "./icons";

export type BracketTeam = { name: string; abbr: string; seed: number; score: number | null };
export type BracketMatchView = {
  top: BracketTeam | null;
  bottom: BracketTeam | null;
  court?: string;
  time?: string;
  /** "top" | "bottom" once decided */
  winner?: "top" | "bottom";
  /** Set for real matchups (both teams known); the card then links to the game. */
  gameId?: string;
  status?: "upcoming" | "live" | "review" | "final";
};
export type BracketRoundView = { title: string; matches: BracketMatchView[] };

function TeamRow({ team, state, time }: { team: BracketTeam | null; state: "win" | "lose" | "open"; time?: string }) {
  return (
    <div className={cn("flex items-center gap-3 px-4 py-3", state === "lose" && "opacity-45")}>
      <Avatar label={team?.abbr ?? "TBD"} size="sm" />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate font-bold", state === "win" ? "text-orange" : state === "lose" ? "text-muted" : "text-navy")}>
          {team ? (
            <>
              {team.seed > 0 && <span className="mr-1.5 text-xs font-semibold text-muted">{team.seed}</span>}
              {team.name}
            </>
          ) : (
            "TBD"
          )}
        </p>
        {time && team && <p className="text-xs text-muted">{time}</p>}
      </div>
      <span className={cn("text-lg font-extrabold tabular-nums", state === "win" ? "text-orange" : "text-muted")}>
        {team?.score ?? ""}
      </span>
    </div>
  );
}

function StatusLine({ status }: { status: NonNullable<BracketMatchView["status"]> }) {
  const label = status === "live" ? "Follow live" : status === "final" || status === "review" ? "Box score" : "Game details";
  return (
    <span className="flex items-center justify-between gap-2 border-t border-card-border px-4 py-2.5 text-sm font-bold text-navy">
      <span className="flex items-center gap-2">
        {status === "live" && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-live-soft px-2 py-0.5 text-[11px] font-bold tracking-wider text-live uppercase">
            <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-live" /> Live
          </span>
        )}
        {status === "review" && (
          <span className="rounded-full bg-navy px-2 py-0.5 text-[11px] font-bold tracking-wider text-card uppercase">Review</span>
        )}
        {label}
      </span>
      <ChevronDownIcon size={18} className="-rotate-90 text-muted" />
    </span>
  );
}

function MatchCard({ m }: { m: BracketMatchView }) {
  const stateOf = (side: "top" | "bottom") => (!m.winner ? "open" : m.winner === side ? "win" : "lose");
  const live = m.status === "live" || m.status === "review";
  const body = (
    <>
      <TeamRow team={m.top} state={stateOf("top")} time={m.time} />
      <div className="border-t border-card-border" />
      <TeamRow team={m.bottom} state={stateOf("bottom")} time={m.time} />
      {m.court && (
        <p className="border-t border-card-border py-2 text-center text-xs font-semibold tracking-[0.2em] text-muted uppercase">
          {m.court}
        </p>
      )}
      {m.gameId && m.status && <StatusLine status={m.status} />}
    </>
  );
  const frame = cn(
    "block w-72 shrink-0 overflow-hidden rounded-2xl border bg-card shadow-card",
    live ? "border-live" : "border-card-border",
  );
  return m.gameId ? (
    <Link href={`/games/${m.gameId}`} className={cn(frame, "transition-colors hover:bg-chip")} aria-label={`Open game: ${m.top?.name ?? "TBD"} vs ${m.bottom?.name ?? "TBD"}`}>
      {body}
    </Link>
  ) : (
    <div className={frame}>{body}</div>
  );
}

/**
 * Rounds laid out left to right, scrolling sideways on phones. Each round's
 * column is vertically spaced so matches line up between their two feeders;
 * bracket lines are drawn with borders.
 */
export function Bracket({ rounds, champion }: { rounds: BracketRoundView[]; champion?: BracketTeam | null }) {
  return (
    <div className="no-scrollbar -mx-4 overflow-x-auto px-4 pb-2">
      <div className="flex min-w-max gap-10">
        {rounds.map((round, r) => (
          <section key={round.title} className="flex flex-col">
            <h2 className="wordmark mb-5 text-3xl text-navy">{round.title}</h2>
            <div className="flex flex-1 flex-col justify-around gap-6">
              {round.matches.map((m, i) => (
                <div key={i} className="relative">
                  <MatchCard m={m} />
                  {r < rounds.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute left-full w-5 border-card-border",
                        i % 2 === 0
                          ? "top-1/2 h-[calc(50%+0.75rem)] rounded-tr-lg border-t-2 border-r-2"
                          : "bottom-1/2 h-[calc(50%+0.75rem)] rounded-br-lg border-r-2 border-b-2",
                      )}
                    />
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
        {champion !== undefined && (
          <section className="flex flex-col">
            <h2 className="wordmark mb-5 text-3xl text-navy">Champion</h2>
            <div className="flex flex-1 items-center">
              <div className="flex w-56 flex-col items-center gap-3 rounded-3xl border-2 border-orange bg-orange-soft p-6 text-center">
                <TrophyIcon size={40} className="text-orange" />
                <p className="text-lg font-extrabold text-orange">{champion ? champion.name : "To be decided"}</p>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

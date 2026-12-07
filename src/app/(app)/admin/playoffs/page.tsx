import Link from "next/link";
import { Suspense } from "react";
import { PlayoffControls } from "@/components/admin/PlayoffControls";
import { PlayoffGameScheduler } from "@/components/admin/PlayoffGameScheduler";
import { AdminSkeleton, AdminsOnly, Section, STATUS_LABEL, teamAbbr } from "@/components/admin/shared";
import { TrophyIcon } from "@/components/icons";
import { RunningLateTag } from "@/components/RunningLate";
import { Avatar, Card, Chip, cn } from "@/components/ui";
import { getAdminContext, loadCourts, loadGames, loadSettings, loadTeams, type GameRow } from "@/lib/data/admin";
import { seedOrder } from "@/lib/tournament/playoffs";
import { computeStandings } from "@/lib/tournament/standings";
import { isBye, roundName, rowWinner, syncBracket } from "../_lib/bracket";
import { fmtTime, toEasternInput } from "../_lib/time";

function MatchCard({
  g,
  name,
  seed,
  court,
  courts,
  day,
}: {
  g: GameRow;
  name: (id: string | null) => string;
  seed: (id: string | null) => number | null;
  court: string | null;
  courts: { id: number; name: string }[];
  day: string;
}) {
  const row = {
    bracket_round: g.bracket_round ?? 0,
    bracket_index: g.bracket_index ?? 0,
    home_team_id: g.home_team_id,
    away_team_id: g.away_team_id,
    status: g.status,
    home_score: g.home_score,
    away_score: g.away_score,
  };
  const bye = isBye(row);
  const winner = rowWinner(row);
  const line = (id: string | null, score: number) => {
    const state = !winner ? "open" : winner === id ? "win" : "lose";
    return (
      <div className={cn("flex items-center gap-2.5 px-3 py-2.5", state === "lose" && "opacity-45")}>
        <Avatar label={id ? teamAbbr(name(id)) : bye ? "—" : "TBD"} size="sm" />
        <p className={cn("min-w-0 flex-1 text-sm leading-tight font-bold break-words", state === "win" ? "text-orange" : state === "lose" ? "text-muted" : "text-navy")}>
          {id ? (
            <>
              <span className="mr-1 text-xs font-semibold text-muted">{seed(id)}</span>
              {name(id)}
            </>
          ) : bye ? (
            "Bye"
          ) : (
            "TBD"
          )}
        </p>
        {!bye && g.status !== "scheduled" && <span className="text-sm font-bold tabular-nums text-text">{score}</span>}
      </div>
    );
  };
  return (
    <Card className="w-64 shrink-0 overflow-hidden">
      {line(g.home_team_id, g.home_score)}
      <div className="border-t border-card-border" />
      {line(g.away_team_id, g.away_score)}
      <div className="flex items-center justify-between border-t border-card-border px-3 py-2 text-[11px] font-semibold tracking-wide text-muted uppercase">
        <span className="flex flex-wrap items-center gap-1.5">
          {bye ? "Advances" : court ? `${court} · ${fmtTime(g.slot_start)}` : "Not scheduled"}
          {!bye && g.home_team_id && g.away_team_id && <RunningLateTag status={g.status} slotStart={g.slot_start} />}
        </span>
        {!bye && (
          <Link href={`/admin/game?id=${g.id}`} className="text-navy hover:underline">
            {STATUS_LABEL[g.status]}
          </Link>
        )}
      </div>
      {!bye && g.status === "scheduled" && g.home_team_id && g.away_team_id && (
        <div className="border-t border-card-border px-3 py-2 text-xs">
          <PlayoffGameScheduler
            gameId={g.id}
            courts={courts}
            courtId={g.court_id}
            day={day}
            time={toEasternInput(g.slot_start).slice(11)}
          />
        </div>
      )}
    </Card>
  );
}

async function Playoffs() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const [teams, regular, playoff, courts, settings] = await Promise.all([
    loadTeams(ctx.supabase),
    loadGames(ctx.supabase, "regular"),
    loadGames(ctx.supabase, "playoff"),
    loadCourts(ctx.supabase),
    loadSettings(ctx.supabase),
  ]);
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const name = (id: string | null) => (id ? (teamName.get(id) ?? "Unknown team") : "TBD");
  const courtName = new Map(courts.map((c) => [c.id, c.name]));
  const unfinished = regular.filter((g) => g.status !== "final").length;
  // Tournament date for single game scheduling: taken from any scheduled game.
  const anySlot = [...playoff, ...regular].find((g) => g.slot_start)?.slot_start ?? null;
  const eventDay = anySlot ? toEasternInput(anySlot).slice(0, 10) : "2027-01-18";

  const rows = playoff.map((g) => ({
    bracket_round: g.bracket_round ?? 0,
    bracket_index: g.bracket_index ?? 0,
    home_team_id: g.home_team_id,
    away_team_id: g.away_team_id,
    status: g.status,
    home_score: g.home_score,
    away_score: g.away_score,
  }));
  const sync = playoff.length ? syncBracket(rows) : null;
  const totalRounds = sync?.rounds ?? 0;

  // Seeds come from first round positions (standard 1 v 16, 8 v 9 order).
  const first = playoff.filter((g) => g.bracket_round === 1).sort((a, b) => (a.bracket_index ?? 0) - (b.bracket_index ?? 0));
  const order = first.length ? seedOrder(first.length * 2) : [];
  const seedOf = new Map<string, number>();
  first.forEach((g, i) => {
    if (g.home_team_id) seedOf.set(g.home_team_id, order[2 * i]);
    if (g.away_team_id) seedOf.set(g.away_team_id, order[2 * i + 1]);
  });

  let qualifiers: string[] = [];
  if (!playoff.length) {
    const finals = regular
      .filter((g) => g.status === "final" && g.home_team_id && g.away_team_id)
      .map((g) => ({ homeTeamId: g.home_team_id!, awayTeamId: g.away_team_id!, homeScore: g.home_score, awayScore: g.away_score }));
    qualifiers = computeStandings(
      teams.map((t) => t.id),
      finals,
    )
      .slice(0, 16)
      .map((r) => r.teamId);
  }

  return (
    <div className="space-y-6">
      <Section
        title="Playoffs"
        action={
          playoff.length ? (
            <Chip className={settings.bracketRevealed ? "bg-live-soft text-live" : "bg-orange-soft text-orange"}>
              {settings.bracketRevealed ? "Revealed" : "Hidden from players"}
            </Chip>
          ) : undefined
        }
      >
        <PlayoffControls
          hasBracket={playoff.length > 0}
          revealed={settings.bracketRevealed}
          unfinishedRegular={unfinished}
          rounds={Array.from({ length: totalRounds }, (_, i) => ({ round: i + 1, name: roundName(i + 1, totalRounds) }))}
        />
        {sync && sync.updates.length > 0 && (
          <p className="rounded-xl bg-orange-soft px-3 py-2 text-sm text-text">
            {sync.updates.length} later round game{sync.updates.length === 1 ? " is" : "s are"} waiting for winners. Tap
            Advance bracket.
          </p>
        )}
        {sync?.conflicts.map((c) => (
          <p key={c} className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-500">
            {c}
          </p>
        ))}
      </Section>

      {sync?.champion && (
        <Card className="flex items-center gap-4 border-orange bg-orange-soft p-5">
          <TrophyIcon size={36} className="text-orange" />
          <div>
            <p className="text-xs font-bold tracking-wider text-orange uppercase">Champion</p>
            <p className="wordmark text-2xl">{name(sync.champion)}</p>
          </div>
        </Card>
      )}

      {playoff.length > 0 ? (
        <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          <div className="flex w-max gap-4">
            {Array.from({ length: totalRounds }, (_, i) => i + 1).map((round) => (
              <div key={round} className="space-y-3">
                <h3 className="wordmark text-xl">{roundName(round, totalRounds)}</h3>
                {playoff
                  .filter((g) => g.bracket_round === round)
                  .sort((a, b) => (a.bracket_index ?? 0) - (b.bracket_index ?? 0))
                  .map((g) => (
                    <MatchCard
                      key={g.id}
                      g={g}
                      name={name}
                      seed={(id) => (id ? (seedOf.get(id) ?? null) : null)}
                      court={g.court_id ? (courtName.get(g.court_id) ?? null) : null}
                      courts={courts}
                      day={eventDay}
                    />
                  ))}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <Section title="Would qualify now">
          {qualifiers.length ? (
            <Card className="divide-y divide-card-border">
              {qualifiers.map((id, i) => (
                <div key={id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-6 text-right font-bold text-orange tabular-nums">{i + 1}</span>
                  <Avatar label={teamAbbr(name(id))} size="sm" />
                  <span className="font-semibold text-text">{name(id)}</span>
                </div>
              ))}
            </Card>
          ) : (
            <p className="text-sm text-muted">No teams yet.</p>
          )}
        </Section>
      )}
    </div>
  );
}

export default function PlayoffsAdminPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Playoffs />
    </Suspense>
  );
}

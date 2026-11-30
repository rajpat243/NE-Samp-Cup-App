import Link from "next/link";
import { Suspense } from "react";
import { GameMoveForm } from "@/components/admin/GameMoveForm";
import { ActionButton, LiveRefresher } from "@/components/admin/kit";
import { buttonCls } from "@/components/admin/styles";
import { AdminSkeleton, AdminsOnly, Section, STATUS_LABEL, teamAbbr } from "@/components/admin/shared";
import { Avatar, Card, Chip, cn, EmptyState } from "@/components/ui";
import {
  fullName,
  getAdminContext,
  loadCourtOfficials,
  loadCourts,
  loadGame,
  loadGameEvents,
  loadMembers,
  loadTeams,
} from "@/lib/data/admin";
import { reopenGame, voidStat } from "../actions";
import { toneOf } from "../_lib/grid";
import { fmtDayTime, TOURNAMENT_TZ } from "../_lib/time";

export const metadata = { title: "Game · Admin" };

const KIND_LABEL: Record<string, string> = {
  pts: "pts",
  reb: "Rebound",
  stl: "Steal",
  blk: "Block",
  pf: "Foul",
  tech: "Technical",
  flagrant: "Flagrant",
};

const DUTY_LABEL = { ref: "Referee", stats: "Stats keeper", clock: "Clock keeper" } as const;

function periodLabel(p: number) {
  if (p <= 0) return "Pre";
  if (p <= 2) return `H${p}`;
  return `OT${p - 2}`;
}

/** UTC ISO to the value a datetime-local input wants, in Eastern time. */
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TOURNAMENT_TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const v = (t: string) => parts.find((p) => p.type === t)?.value;
  return `${v("year")}-${v("month")}-${v("day")}T${v("hour")}:${v("minute")}`;
}

async function GameAdmin({ searchParams }: { searchParams: PageProps<"/admin/game">["searchParams"] }) {
  const raw = (await searchParams).id;
  const id = typeof raw === "string" ? raw : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <EmptyState message="Pick a game from the master grid." />;
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const game = await loadGame(ctx.supabase, id);
  if (!game) return <EmptyState message="That game doesn't exist (it may have been replaced by a new schedule)." />;
  const [teams, courts, { members }, events, crew] = await Promise.all([
    loadTeams(ctx.supabase),
    loadCourts(ctx.supabase),
    loadMembers(ctx.supabase),
    loadGameEvents(ctx.supabase, id),
    loadCourtOfficials(ctx.supabase),
  ]);
  const team = new Map(teams.map((t) => [t.id, t.name]));
  const who = new Map(members.map((m) => [m.id, fullName(m)]));
  const home = game.home_team_id ? (team.get(game.home_team_id) ?? "Unknown") : "TBD";
  const away = game.away_team_id ? (team.get(game.away_team_id) ?? "Unknown") : "TBD";
  const court = courts.find((c) => c.id === game.court_id);
  const onCourt = crew.filter((c) => c.court_id === game.court_id);
  const tone = toneOf(game.status);

  return (
    <div className="space-y-5">
      <Link href="/admin" className="text-sm font-semibold text-navy hover:underline">
        ← Master grid
      </Link>
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>{court?.name ?? "No court"}</span>·<span>{fmtDayTime(game.slot_start)}</span>
          {game.phase === "playoff" && <Chip className="px-2 py-0.5 text-xs">Playoff round {game.bracket_round}</Chip>}
          <span
            className={cn(
              "ml-auto rounded-full px-3 py-1 text-xs font-bold tracking-wider uppercase",
              tone === "live" ? "bg-live-soft text-live" : tone === "final" ? "bg-orange-soft text-orange" : "bg-chip text-chip-text",
            )}
          >
            {STATUS_LABEL[game.status]}
          </span>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex min-w-0 flex-col items-start gap-1">
            <Avatar label={teamAbbr(home)} tone="solid" />
            <p className="line-clamp-2 w-full font-bold break-words text-text">{home}</p>
          </div>
          <p className="text-3xl font-extrabold text-orange tabular-nums">
            {game.home_score} – {game.away_score}
          </p>
          <div className="flex min-w-0 flex-col items-end gap-1 text-right">
            <Avatar label={teamAbbr(away)} tone="solid" />
            <p className="line-clamp-2 w-full font-bold break-words text-text">{away}</p>
          </div>
        </div>
        <LiveRefresher active={tone === "live"} />
        <div className="flex flex-wrap gap-2">
          <Link href={`/scorekeeper/${game.id}`} className={buttonCls("primary", "sm")}>
            Open scorekeeper console
          </Link>
          <Link href={`/games/${game.id}`} className={buttonCls("secondary", "sm")}>
            Public game page
          </Link>
          {game.status === "final" && (
            <ActionButton
              size="sm"
              variant="danger"
              confirm="Reopen this final game? It goes back to review so the score can be corrected, and standings change until it's final again."
              action={reopenGame.bind(null, game.id)}
            >
              Reopen game
            </ActionButton>
          )}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Court and time">
          <Card className="p-4">
            {game.status === "scheduled" ? (
              <GameMoveForm gameId={game.id} courts={courts} courtId={game.court_id} localStart={toLocalInput(game.slot_start)} />
            ) : (
              <p className="text-sm text-muted">This game has started, so it stays where it is.</p>
            )}
          </Card>
        </Section>
        <Section title="Crew">
          <Card className="divide-y divide-card-border">
            {onCourt.length ? (
              onCourt.map((c) => (
                <div key={c.profile_id} className="flex justify-between px-4 py-2.5 text-sm">
                  <span className="font-semibold text-text">{who.get(c.profile_id) ?? "Unknown"}</span>
                  <span className="text-muted">{DUTY_LABEL[c.duty]}</span>
                </div>
              ))
            ) : (
              <p className="px-4 py-3 text-sm text-muted">
                No crew on this court. <Link href="/admin/courts" className="font-semibold text-navy">Assign one</Link>
              </p>
            )}
          </Card>
        </Section>
      </div>

      <Section title={`Plays (${events.filter((e) => !e.voided_at).length})`}>
        {events.length === 0 ? (
          <p className="text-sm text-muted">No plays recorded yet.</p>
        ) : (
          <Card className="divide-y divide-card-border">
            {events.map((e) => (
              <div key={e.id} className={cn("flex items-center gap-3 px-4 py-2.5", e.voided_at && "opacity-50")}>
                <span className="w-10 shrink-0 text-xs font-bold text-muted">{periodLabel(e.period)}</span>
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate text-sm font-semibold text-text", e.voided_at && "line-through")}>
                    {e.kind === "pts" ? `+${e.value} ` : ""}
                    {KIND_LABEL[e.kind] ?? e.kind} · {who.get(e.player_id) ?? "Unknown"}
                  </p>
                  <p className="text-xs text-muted">
                    {teamAbbr(team.get(e.team_id))} · {new Intl.DateTimeFormat("en-US", { timeZone: TOURNAMENT_TZ, hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date(e.created_at))}
                    {e.voided_at ? " · removed" : ""}
                  </p>
                </div>
                {!e.voided_at && (
                  <ActionButton
                    size="sm"
                    variant="quiet"
                    showResult={false}
                    confirm={`Remove this ${KIND_LABEL[e.kind] ?? e.kind}? The score updates straight away.`}
                    action={voidStat.bind(null, e.id)}
                  >
                    Remove
                  </ActionButton>
                )}
              </div>
            ))}
          </Card>
        )}
      </Section>
    </div>
  );
}

export default function GameAdminPage({ searchParams }: PageProps<"/admin/game">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <GameAdmin searchParams={searchParams} />
    </Suspense>
  );
}

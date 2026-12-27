"use client";

import { useMemo, useState, useTransition } from "react";
import { publishSchedule, type ActionResult } from "@/app/(app)/admin/actions";
import type { PreviewGame } from "@/app/(app)/admin/_lib/publish";
import { easternToUtc, fmtDayTime, fmtTime } from "@/app/(app)/admin/_lib/time";
import { Card, Chip, cn } from "@/components/ui";
import { backToBackTeams, findConflicts, generateRegularSeason, ScheduleError } from "@/lib/tournament/schedule";
import { buttonCls, Field, inputCls, Notice } from "./kit";
import { teamAbbr } from "./shared";

type TeamOpt = { id: string; name: string; size: number };

export function ScheduleGenerator({
  teams,
  courts,
  existing,
  started,
}: {
  teams: TeamOpt[];
  courts: { id: number; name: string }[];
  existing: number;
  started: number;
}) {
  const [date, setDate] = useState("2027-01-18");
  const [time, setTime] = useState("10:30");
  const [slotMinutes, setSlotMinutes] = useState(20);
  const [courtCount, setCourtCount] = useState(Math.min(6, courts.length) || 1);
  const [rest, setRest] = useState(1);
  const [preview, setPreview] = useState<PreviewGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  const short = teams.filter((t) => t.size < 3);
  const even = teams.length % 2 === 0;
  const teamName = useMemo(() => new Map(teams.map((t) => [t.id, t.name])), [teams]);

  const generate = () => {
    setError(null);
    setResult(null);
    try {
      const startsAt = easternToUtc(`${date}T${time}`);
      const res = generateRegularSeason({
        teamIds: teams.map((t) => t.id),
        courts: courtCount,
        startsAt,
        slotMinutes,
        gamesPerTeam: 4,
        minRestSlots: rest,
      });
      setPreview(res.games.map((g) => ({ ...g, startsAt: g.startsAt.toISOString() })));
    } catch (e) {
      setPreview(null);
      setError(e instanceof ScheduleError || e instanceof Error ? e.message : "Couldn't build a schedule.");
    }
  };

  const conflicts = preview ? findConflicts(preview) : [];
  const backToBack = preview ? backToBackTeams(preview) : [];
  const slots = preview ? [...new Set(preview.map((g) => g.startsAt))].sort() : [];
  const endsAt = slots.length ? new Date(new Date(slots[slots.length - 1]).getTime() + slotMinutes * 60_000) : null;

  const publish = () => {
    if (!preview) return;
    const msg = existing
      ? `Replace the current schedule (${existing} games) with this one? Nothing has started yet, so no results are lost.`
      : `Publish ${preview.length} games? Players will see their schedule right away.`;
    if (!window.confirm(msg)) return;
    start(async () => {
      const r = await publishSchedule(preview, existing > 0);
      setResult(r);
      if (r.ok) setPreview(null);
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Chip>{teams.length} teams</Chip>
        <Chip className={even ? "" : "bg-red-500/10 text-red-500"}>
          {even ? "Even number of teams" : "Odd number of teams: add one more team first"}
        </Chip>
        <Chip>{courts.length} courts</Chip>
        {existing > 0 && <Chip className="bg-orange-soft text-orange">{existing} games already published</Chip>}
      </div>
      {short.length > 0 && (
        <p className="rounded-xl bg-orange-soft px-3 py-2 text-sm text-text">
          {short.map((t) => t.name).join(", ")} {short.length === 1 ? "has" : "have"} fewer than 3 players. You can still
          schedule, but fix the rosters before game day.
        </p>
      )}
      {started > 0 && (
        <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-500">
          {started} game{started === 1 ? " has" : "s have"} started, so the schedule can no longer be replaced. Move single
          games from the grid instead.
        </p>
      )}

      <Card className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Date">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </Field>
        <Field label="First game (Eastern)">
          <input type="time" value={time} step={300} onChange={(e) => setTime(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Slot length">
          <select value={slotMinutes} onChange={(e) => setSlotMinutes(Number(e.target.value))} className={inputCls}>
            {[15, 20, 25, 30].map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
        </Field>
        <Field label="Courts to use">
          <select value={courtCount} onChange={(e) => setCourtCount(Number(e.target.value))} className={inputCls}>
            {courts.map((_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Rest between games">
          <select value={rest} onChange={(e) => setRest(Number(e.target.value))} className={inputCls}>
            <option value={0}>Back to back allowed</option>
            <option value={1}>At least 1 slot off</option>
            <option value={2}>At least 2 slots off</option>
          </select>
        </Field>
      </Card>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!courts.length || !even || teams.length < 6}
          onClick={generate}
          className={buttonCls(preview ? "secondary" : "primary")}
        >
          {preview ? "Shuffle again" : "Generate preview"}
        </button>
        {preview && started === 0 && (
          <button type="button" disabled={pending || conflicts.length > 0} onClick={publish} className={buttonCls("primary")}>
            {pending ? "Publishing…" : existing ? "Replace schedule" : "Publish schedule"}
          </button>
        )}
      </div>
      {!courts.length && <p className="text-sm text-muted">Create courts first.</p>}
      {teams.length > 0 && teams.length < 6 && <p className="text-sm text-muted">Four different opponents each needs at least 6 teams.</p>}
      {error && <Notice result={{ ok: false, message: error }} />}
      <Notice result={result} />

      {preview && (
        <Card className="space-y-4 p-4">
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <p>
              <span className="font-bold text-text">{preview.length}</span> <span className="text-muted">games</span>
            </p>
            <p>
              <span className="font-bold text-text">{slots.length}</span> <span className="text-muted">time slots</span>
            </p>
            <p>
              <span className="text-muted">Ends about</span> <span className="font-bold text-text">{endsAt ? fmtDayTime(endsAt) : ""}</span>
            </p>
            <p className={cn("font-semibold", conflicts.length ? "text-red-500" : "text-live")}>
              {conflicts.length ? `${conflicts.length} conflicts` : "No court, team or repeat conflicts"}
            </p>
          </div>
          {backToBack.length > 0 && (
            <p className="rounded-xl bg-orange-soft px-3 py-2 text-sm text-text">
              {backToBack.length} team{backToBack.length === 1 ? " plays" : "s play"} back to back:{" "}
              {backToBack.map((t) => teamName.get(t) ?? t).join(", ")}. Pick more rest above and generate again to avoid it.
            </p>
          )}
          {conflicts.length > 0 && (
            <ul className="list-disc pl-5 text-sm text-red-500">
              {conflicts.slice(0, 10).map((c) => (
                <li key={c.message}>{c.message}</li>
              ))}
            </ul>
          )}
          <div className="space-y-3">
            {slots.map((s) => (
              <div key={s}>
                <p className="mb-1.5 text-sm font-bold text-navy">{fmtTime(s)}</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {preview
                    .filter((g) => g.startsAt === s)
                    .sort((a, b) => a.court - b.court)
                    .map((g) => (
                      <div key={`${g.court}-${g.homeTeamId}`} className="flex items-center gap-2 rounded-xl bg-chip px-3 py-2 text-sm">
                        <span className="w-16 shrink-0 text-xs font-semibold text-muted">{courts[g.court]?.name}</span>
                        <span className="min-w-0 font-semibold break-words text-text" title={`${teamName.get(g.homeTeamId)} vs ${teamName.get(g.awayTeamId)}`}>
                          <span className="sm:hidden">
                            {teamAbbr(teamName.get(g.homeTeamId))} vs {teamAbbr(teamName.get(g.awayTeamId))}
                          </span>
                          <span className="hidden sm:inline">
                            {teamName.get(g.homeTeamId)} vs {teamName.get(g.awayTeamId)}
                          </span>
                        </span>
                        <span className="ml-auto shrink-0 text-xs text-muted">R{g.round}</span>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

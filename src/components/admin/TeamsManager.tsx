"use client";

import { useMemo, useState, useTransition } from "react";
import { movePlayer, swapPlayers, updateTeam, type ActionResult } from "@/app/(app)/admin/actions";
import { Avatar, Card, Chip, cn } from "@/components/ui";
import { buttonCls, inputCls, Notice } from "./kit";
import { teamAbbr } from "./shared";

export type TeamView = { id: string; number: number | null; name: string; center: string; players: { id: string; name: string; bkmsId: string; size: string | null }[] };
export type FreePlayer = { id: string; name: string; bkmsId: string; center: string };

function TeamHeader({ t }: { t: TeamView }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(t.name);
  const [center, setCenter] = useState(t.center);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const size = t.players.length;

  if (editing) {
    return (
      <div className="space-y-2">
        <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Team name" className={inputCls} />
        <input value={center} onChange={(e) => setCenter(e.target.value)} aria-label="Center" placeholder="Center" className={inputCls} />
        <div className="flex gap-2">
          <button
            type="button"
            disabled={pending}
            className={buttonCls("primary", "sm")}
            onClick={() =>
              start(async () => {
                const r = await updateTeam(t.id, name, center);
                setResult(r);
                if (r.ok) setEditing(false);
              })
            }
          >
            {pending ? "Saving…" : "Save"}
          </button>
          <button type="button" className={buttonCls("secondary", "sm")} onClick={() => setEditing(false)}>
            Cancel
          </button>
        </div>
        <Notice result={result} />
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Avatar label={teamAbbr(t.name)} tone="solid" />
        <div className="min-w-0 flex-1 basis-32">
          <p className="font-bold break-words text-text">
            {t.number != null && <span className="mr-1.5 text-muted">#{t.number}</span>}
            {t.name}
          </p>
          <p className="truncate text-sm text-muted">{t.center || "No center"}</p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Chip className={cn("whitespace-nowrap", size < 3 && "bg-red-500/10 text-red-500", size === 4 && "bg-orange-soft text-orange")}>
            {size < 3 ? `${size} · needs players` : size === 4 ? "4 · full" : `${size} players`}
          </Chip>
          <button type="button" onClick={() => setEditing(true)} className={buttonCls("quiet", "sm")}>
            Edit
          </button>
        </div>
      </div>
      <Notice result={result} />
    </div>
  );
}

function PlayerRow({
  p,
  team,
  teams,
}: {
  p: { id: string; name: string; bkmsId: string; size: string | null };
  team: TeamView;
  teams: TeamView[];
}) {
  const [mode, setMode] = useState<"none" | "move" | "swap">("none");
  const [target, setTarget] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const others = teams.filter((t) => t.id !== team.id);
  const swapOptions = others.flatMap((t) => t.players.map((x) => ({ ...x, team: t.name })));

  const go = () => {
    if (!target) return;
    start(async () => {
      const r =
        mode === "move"
          ? await movePlayer(p.id, target === "none" ? null : target)
          : await swapPlayers(p.id, target);
      setResult(r);
      if (r.ok) {
        setMode("none");
        setTarget("");
      }
    });
  };

  return (
    <li className="space-y-2 py-2.5">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-text">{p.name}</p>
          <p className="text-xs text-muted">
            BKMS {p.bkmsId} · Size <span className="font-semibold text-text">{p.size ?? "not set"}</span>
          </p>
        </div>
        <button type="button" className={buttonCls("quiet", "sm")} onClick={() => setMode(mode === "move" ? "none" : "move")}>
          Move
        </button>
        <button type="button" className={buttonCls("quiet", "sm")} onClick={() => setMode(mode === "swap" ? "none" : "swap")}>
          Swap
        </button>
      </div>
      {mode !== "none" && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <select value={target} onChange={(e) => setTarget(e.target.value)} className={cn(inputCls, "py-2 text-sm")}>
            <option value="">{mode === "move" ? "Move to team…" : "Swap with…"}</option>
            {mode === "move" ? (
              <>
                {others.map((t) => (
                  <option key={t.id} value={t.id} disabled={t.players.length >= 4}>
                    {t.name} ({t.players.length}){t.players.length >= 4 ? " · full" : ""}
                  </option>
                ))}
                <option value="none">Take off this team</option>
              </>
            ) : (
              swapOptions.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {x.team}
                </option>
              ))
            )}
          </select>
          <button type="button" disabled={!target || pending} onClick={go} className={buttonCls("primary", "sm")}>
            {pending ? "Working…" : mode === "move" ? "Move" : "Swap"}
          </button>
        </div>
      )}
      <Notice result={result} />
    </li>
  );
}

function FreePlayerRow({ p, teams }: { p: FreePlayer; teams: TeamView[] }) {
  const [target, setTarget] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  return (
    <li className="space-y-2 py-2.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-text">{p.name}</p>
          <p className="text-xs text-muted">
            BKMS {p.bkmsId} · {p.center || "No center"}
          </p>
        </div>
        <div className="flex gap-2">
          <select value={target} onChange={(e) => setTarget(e.target.value)} className={cn(inputCls, "py-2 text-sm sm:w-56")}>
            <option value="">Add to team…</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id} disabled={t.players.length >= 4}>
                {t.name} ({t.players.length})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!target || pending}
            className={buttonCls("primary", "sm")}
            onClick={() => start(async () => setResult(await movePlayer(p.id, target)))}
          >
            Add
          </button>
        </div>
      </div>
      <Notice result={result} />
    </li>
  );
}

export function TeamsManager({ teams, free }: { teams: TeamView[]; free: FreePlayer[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n
      ? teams.filter((t) => [t.name, t.center, ...t.players.map((p) => p.name)].some((s) => s.toLowerCase().includes(n)))
      : teams;
  }, [teams, q]);
  const short = teams.filter((t) => t.players.length < 3).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-sm">
        <Chip>{teams.length} teams</Chip>
        <Chip className={teams.length % 2 ? "bg-red-500/10 text-red-500" : ""}>
          {teams.length % 2 ? "Odd number: add a team before scheduling" : "Even number"}
        </Chip>
        {short > 0 && <Chip className="bg-red-500/10 text-red-500">{short} short of 3 players</Chip>}
      </div>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search team, center or player" className={inputCls} />
      <div className="grid gap-3 lg:grid-cols-2">
        {shown.map((t) => (
          <Card key={t.id} className="space-y-2 p-4">
            <TeamHeader t={t} />
            <ul className="divide-y divide-card-border">
              {t.players.map((p) => (
                <PlayerRow key={p.id} p={p} team={t} teams={teams} />
              ))}
            </ul>
          </Card>
        ))}
      </div>
      {free.length > 0 && (
        <Card className="space-y-1 p-4">
          <p className="font-bold text-text">Players without a team ({free.length})</p>
          <ul className="divide-y divide-card-border">
            {free.map((p) => (
              <FreePlayerRow key={p.id} p={p} teams={teams} />
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, cn } from "@/components/ui";
import { formatSlotTime } from "@/lib/live/derive";
import { reportMissingTeam, resolveMissingTeam, useMissingAlerts, type MissingAlert } from "@/lib/live/missingTeam";
import type { TeamSide } from "@/lib/live/types";

/**
 * For refs and scorekeepers: tell the admins a team hasn't shown up, so they
 * can call them to the court on the mic. Shows the alert's status and closes
 * when the team arrives.
 */
export function MissingTeamControl({
  gameId,
  status,
  home,
  away,
}: {
  gameId: string;
  status: string;
  home: TeamSide | null;
  away: TeamSide | null;
}) {
  const { alerts, refresh } = useMissingAlerts(gameId);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<TeamSide | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (status === "final") return null;
  const teams = [home, away].filter((t): t is TeamSide => Boolean(t));
  const flagged = new Set(alerts.map((a) => a.team_id));
  const available = teams.filter((t) => !flagged.has(t.id));
  const nameOf = (id: string) => teams.find((t) => t.id === id)?.name ?? "Team";

  const send = async () => {
    if (!picked) return;
    setBusy(true);
    setError(null);
    const { error: err } = await reportMissingTeam(gameId, picked.id);
    setBusy(false);
    if (err) return setError(err);
    setPicked(null);
    setOpen(false);
    refresh();
  };
  const arrived = async (a: MissingAlert) => {
    setBusy(true);
    const { error: err } = await resolveMissingTeam(a.id, "arrived");
    setBusy(false);
    if (err) setError(err);
    refresh();
  };

  return (
    <div className="space-y-2" data-testid="missing-team">
      {alerts.map((a) => (
        <div
          key={a.id}
          role="status"
          data-testid="missing-team-status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-2xl px-4 py-3",
            a.resolution === "announced" ? "bg-live-soft text-live" : "bg-orange-soft text-orange",
          )}
        >
          <div className="min-w-0">
            <p className="font-bold break-words">{nameOf(a.team_id)} missing</p>
            <p className="text-xs font-semibold">
              {a.resolution === "announced" ? "Announced on the mic" : "Admin notified, waiting for an announcement"}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => arrived(a)}
            data-testid="missing-team-arrived"
            className="min-h-11 shrink-0 rounded-full bg-card px-4 text-sm font-bold text-navy shadow-card disabled:opacity-50"
          >
            Team arrived
          </button>
        </div>
      ))}

      {available.length > 0 &&
        (!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            data-testid="missing-team-open"
            className="min-h-11 w-full rounded-full border border-card-border bg-card text-sm font-bold text-muted shadow-card hover:text-text"
          >
            Team not here? Tell the admins
          </button>
        ) : (
          <Card className="space-y-3 px-4 py-4">
            <p className="text-sm font-bold text-navy">Which team is missing?</p>
            <div className="grid grid-cols-2 gap-2">
              {available.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPicked(t)}
                  data-testid={`missing-pick-${t.id}`}
                  className={cn(
                    "min-h-12 rounded-2xl border px-3 py-2 text-sm font-bold break-words",
                    picked?.id === t.id ? "border-orange bg-orange text-white" : "border-card-border bg-card text-navy",
                  )}
                >
                  {t.name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setPicked(null);
                }}
                className="min-h-11 rounded-full bg-chip text-sm font-bold text-chip-text"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!picked || busy}
                onClick={send}
                data-testid="missing-team-send"
                className="min-h-11 rounded-full bg-orange text-sm font-bold text-white disabled:opacity-40"
              >
                {busy ? "Sending…" : "Notify admins"}
              </button>
            </div>
          </Card>
        ))}
      {error && <p className="text-center text-xs font-semibold text-red-500">{error}</p>}
    </div>
  );
}

/** Short two tone beep with the Web Audio API (no sound files). */
function useBeep() {
  const ctxRef = useRef<AudioContext | null>(null);
  const pending = useRef(false);

  const play = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx || ctx.state !== "running") {
      // Browsers only allow sound after the person has touched the page; play on the next tap.
      pending.current = true;
      return;
    }
    const now = ctx.currentTime;
    [0, 0.25, 0.5].forEach((t, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = i === 1 ? 660 : 880;
      gain.gain.setValueAtTime(0.0001, now + t);
      gain.gain.exponentialRampToValueAtTime(0.3, now + t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + 0.22);
    });
  }, []);

  useEffect(() => {
    const unlock = () => {
      try {
        if (!ctxRef.current) {
          const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (!AC) return;
          ctxRef.current = new AC();
        }
        void ctxRef.current.resume().then(() => {
          if (pending.current) {
            pending.current = false;
            play();
          }
        });
      } catch {
        // no sound on this device; the popup still shows
      }
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [play]);

  return play;
}

function alertLine(a: MissingAlert) {
  const when = formatSlotTime(a.game?.slot_start);
  return `${a.court?.name ?? "Court ?"}${when ? ` · ${when} game` : ""}`;
}

/**
 * Admins only, on every page: pops up (with a beep) when an official reports a
 * missing team. "Announced" tells the official it was called on the mic;
 * "Dismiss" hides it on this device only.
 */
export function MissingTeamPopup() {
  const { alerts, refresh } = useMissingAlerts();
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const seen = useRef<Set<string> | null>(null);
  const beep = useBeep();
  const waiting = alerts.filter((a) => a.resolution === null && !hidden.has(a.id));

  useEffect(() => {
    // The first load only records what's already open, so a page change doesn't beep again.
    if (seen.current === null) {
      seen.current = new Set(alerts.map((a) => a.id));
      if (alerts.some((a) => a.resolution === null)) beep();
      return;
    }
    const fresh = alerts.filter((a) => !seen.current!.has(a.id));
    fresh.forEach((a) => seen.current!.add(a.id));
    if (fresh.some((a) => a.resolution === null)) beep();
  }, [alerts, beep]);

  if (!waiting.length) return null;
  return (
    <div className="fixed inset-x-0 top-3 z-[60] mx-auto flex w-full max-w-md flex-col gap-2 px-3" data-testid="missing-team-popup">
      {waiting.map((a) => (
        <div key={a.id} role="alert" className="rounded-3xl border-2 border-orange bg-card p-4 shadow-xl">
          <p className="text-xs font-bold tracking-wider text-orange uppercase">Team missing</p>
          <p className="mt-1 text-lg leading-tight font-extrabold break-words text-navy">{a.team?.name ?? "A team"}</p>
          <p className="text-sm font-semibold text-muted">{alertLine(a)}</p>
          <p className="mt-1 text-sm text-text">Please call them to the court on the mic.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setHidden((h) => new Set(h).add(a.id))}
              className="min-h-11 rounded-full bg-chip text-sm font-bold text-chip-text"
            >
              Dismiss
            </button>
            <button
              type="button"
              data-testid="missing-team-announced"
              onClick={async () => {
                await resolveMissingTeam(a.id, "announced");
                refresh();
              }}
              className="min-h-11 rounded-full bg-orange text-sm font-bold text-white"
            >
              Announced
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Admin home: every open missing team alert, including ones already announced. */
export function OpenMissingAlerts() {
  const { alerts, refresh } = useMissingAlerts();
  if (!alerts.length) return null;
  return (
    <Card className="divide-y divide-card-border border-orange" data-testid="open-missing-alerts">
      <p className="px-4 py-3 text-sm font-bold text-orange">Teams reported missing</p>
      {alerts.map((a) => (
        <div key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="font-semibold break-words text-text">{a.team?.name ?? "Team"}</p>
            <p className="text-xs text-muted">
              {alertLine(a)} · {a.resolution === "announced" ? "Announced" : "Not announced yet"}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            {a.resolution !== "announced" && (
              <button
                type="button"
                onClick={async () => {
                  await resolveMissingTeam(a.id, "announced");
                  refresh();
                }}
                className="rounded-full bg-orange px-3 py-1.5 text-xs font-bold text-white"
              >
                Announced
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await resolveMissingTeam(a.id, "dismissed");
                refresh();
              }}
              className="rounded-full bg-chip px-3 py-1.5 text-xs font-bold text-chip-text"
            >
              Clear
            </button>
          </div>
        </div>
      ))}
    </Card>
  );
}

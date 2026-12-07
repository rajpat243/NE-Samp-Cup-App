"use client";

import Link from "next/link";
import { useNowEvery } from "@/components/RunningLate";
import { Card } from "@/components/ui";
import { isRunningLate } from "@/lib/live/derive";
import { fmtTime } from "@/app/(app)/admin/_lib/time";
import { buttonCls } from "./styles";

export type LateCandidate = { id: string; slot_start: string | null; status: string; home: string; away: string; court: string };

/**
 * Games whose start time has passed but that nobody has started yet, oldest
 * first, each with a one tap way into the scorekeeper console. Rechecks every
 * 30 seconds, so games show up here without a reload.
 */
export function RunningLateList({ games }: { games: LateCandidate[] }) {
  const now = useNowEvery();
  if (now === null) return null;
  const late = games
    .filter((g) => isRunningLate(g, now))
    .sort((a, b) => (a.slot_start ?? "").localeCompare(b.slot_start ?? ""));
  if (!late.length) return null;
  return (
    <section className="space-y-2" data-testid="running-late-list">
      <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold text-navy">
        <span className="rounded-full bg-late-soft px-2.5 py-0.5 text-xs font-bold tracking-wide text-late uppercase">
          Running late
        </span>
        {late.length} game{late.length === 1 ? "" : "s"} not started
      </h2>
      <Card className="divide-y divide-card-border border-late/60">
        {late.map((g) => (
          <div key={g.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
            <Link href={`/admin/game?id=${g.id}`} className="min-w-0 flex-1 hover:underline">
              <p className="font-semibold break-words text-text">
                {g.home} vs {g.away}
              </p>
              <p className="text-xs font-semibold text-late">
                {g.court} · due {fmtTime(g.slot_start)} · {Math.max(1, Math.floor((now - Date.parse(g.slot_start ?? "")) / 60_000))} min late
              </p>
            </Link>
            <Link href={`/scorekeeper/${g.id}`} className={buttonCls("primary", "sm")}>
              Start game
            </Link>
          </div>
        ))}
      </Card>
    </section>
  );
}

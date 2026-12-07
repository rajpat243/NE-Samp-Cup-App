"use client";

import { useState, useTransition } from "react";
import { delayCourt } from "@/app/(app)/admin/actions";
import type { ActionResult } from "@/app/(app)/admin/actions";
import { buttonCls, inputCls, Notice } from "./kit";

const QUICK = [5, 10, 15];

/**
 * Pushes this game and every later game on the same court that hasn't
 * started back by a few minutes, for when a court falls behind.
 */
export function DelayCourtTool({ gameId, court, laterCount }: { gameId: string; court: string; laterCount: number }) {
  const [custom, setCustom] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  const delay = (mins: number) => {
    const games = laterCount + 1;
    const what = laterCount ? `this game and ${laterCount} later game${laterCount === 1 ? "" : "s"} on ${court} (${games} in total)` : "this game";
    if (!window.confirm(`Push ${what} back ${mins} minute${mins === 1 ? "" : "s"}?`)) return;
    start(async () => setResult(await delayCourt(gameId, mins)));
  };
  const customMins = Number(custom);
  const customOk = Number.isInteger(customMins) && customMins >= 1 && customMins <= 240;

  return (
    <div className="space-y-3" data-testid="delay-court">
      <p className="text-sm text-muted">
        Running behind on {court}?{" "}
        {laterCount
          ? `Push this game and the ${laterCount} later game${laterCount === 1 ? "" : "s"} on this court back together.`
          : "Push this game back. No later games on this court are waiting."}{" "}
        Games that have started stay put.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {QUICK.map((m) => (
          <button key={m} type="button" disabled={pending} onClick={() => delay(m)} className={buttonCls("secondary", "sm")}>
            +{m} min
          </button>
        ))}
        <span className="flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={240}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="Min"
            aria-label="Custom delay in minutes"
            className={inputCls.replace("w-full", "w-20")}
          />
          <button type="button" disabled={pending || !customOk} onClick={() => delay(customMins)} className={buttonCls("primary", "sm")}>
            {pending ? "Working…" : "Delay"}
          </button>
        </span>
      </div>
      <Notice result={result} />
    </div>
  );
}

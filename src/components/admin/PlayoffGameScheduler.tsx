"use client";

import { useState } from "react";
import { moveGame } from "@/app/(app)/admin/actions";
import { ActionButton, inputCls } from "./kit";

/**
 * Puts one playoff game on a court at a time, so a second round game can tip
 * off as soon as its two teams are ready instead of waiting for the whole round.
 * `day` is the tournament date (YYYY-MM-DD, Eastern); only the time is picked.
 */
export function PlayoffGameScheduler({
  gameId,
  courts,
  courtId,
  day,
  time,
}: {
  gameId: string;
  courts: { id: number; name: string }[];
  courtId: number | null;
  day: string;
  time: string;
}) {
  const [open, setOpen] = useState(false);
  const [court, setCourt] = useState(courtId ? String(courtId) : "");
  const [when, setWhen] = useState(time);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="font-bold text-orange hover:underline">
        {courtId ? "Change court or time" : "Schedule this game"}
      </button>
    );
  }
  return (
    <div className="w-full space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <select aria-label="Court" value={court} onChange={(e) => setCourt(e.target.value)} className={inputCls}>
          <option value="">Pick a court</option>
          {courts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input aria-label="Start time" type="time" step={300} value={when} onChange={(e) => setWhen(e.target.value)} className={inputCls} />
      </div>
      <div className="flex items-start gap-2">
        <ActionButton
          size="sm"
          action={async () => {
            if (!court || !when) return { ok: false, message: "Pick a court and a start time." };
            return moveGame(gameId, Number(court), `${day}T${when}`);
          }}
        >
          Save
        </ActionButton>
        <button type="button" onClick={() => setOpen(false)} className="pt-1.5 text-xs font-semibold text-muted hover:underline">
          Cancel
        </button>
      </div>
    </div>
  );
}

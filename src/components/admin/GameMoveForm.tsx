"use client";

import { useState } from "react";
import { moveGame } from "@/app/(app)/admin/actions";
import { ActionButton, Field, inputCls } from "./kit";

/** Court and Eastern start time for one game. */
export function GameMoveForm({
  gameId,
  courts,
  courtId,
  localStart,
}: {
  gameId: string;
  courts: { id: number; name: string }[];
  courtId: number | null;
  localStart: string;
}) {
  const [court, setCourt] = useState(courtId ? String(courtId) : "");
  const [when, setWhen] = useState(localStart);
  // When the saved court or time changes underneath us (a save, or a court
  // delay), show the new values without remounting, so the save notice stays.
  const [synced, setSynced] = useState({ courtId, localStart });
  if (synced.courtId !== courtId || synced.localStart !== localStart) {
    setSynced({ courtId, localStart });
    setCourt(courtId ? String(courtId) : "");
    setWhen(localStart);
  }
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Court">
          <select value={court} onChange={(e) => setCourt(e.target.value)} className={inputCls}>
            <option value="">No court</option>
            {courts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Start (Eastern)">
          <input type="datetime-local" step={300} value={when} onChange={(e) => setWhen(e.target.value)} className={inputCls} />
        </Field>
      </div>
      <ActionButton variant="secondary" action={() => moveGame(gameId, court ? Number(court) : null, when)}>
        Save court and time
      </ActionButton>
    </div>
  );
}

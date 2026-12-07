"use client";

import { useState } from "react";
import { setLunchWindow } from "@/app/(app)/admin/actions";
import { fmtTime } from "@/app/(app)/admin/_lib/time";
import { Card } from "@/components/ui";
import { ActionButton, Field, inputCls } from "./kit";

/**
 * When lunch is being served. Each team then sees a suggested time to eat at
 * the top of the Food Menu tab: the biggest gap of 30+ minutes between their
 * games inside this window. `day` is the tournament date (YYYY-MM-DD, Eastern).
 */
export function LunchWindowForm({
  day,
  start,
  end,
  startIso,
  endIso,
}: {
  day: string;
  start: string;
  end: string;
  startIso: string | null;
  endIso: string | null;
}) {
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-lg font-bold text-text">Lunch window</p>
        <p className="text-xs text-muted">{startIso && endIso ? `${fmtTime(startIso)} to ${fmtTime(endIso)}` : "Not set yet"}</p>
      </div>
      <p className="text-sm text-muted">
        When lunch is served. Each team gets a suggested time to eat at the top of the Food Menu tab, based on the biggest
        break of 30 minutes or more between their games. It follows schedule changes on its own.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Starts">
          <input type="time" step={300} value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Ends">
          <input type="time" step={300} value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} />
        </Field>
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <ActionButton action={() => setLunchWindow(from ? `${day}T${from}` : "", to ? `${day}T${to}` : "")}>Save</ActionButton>
        {(startIso || endIso) && (
          <ActionButton
            variant="secondary"
            confirm="Clear the lunch window? Teams will stop seeing a suggested lunch time."
            action={async () => {
              const r = await setLunchWindow("", "");
              if (r.ok) {
                setFrom("");
                setTo("");
              }
              return r;
            }}
          >
            Clear
          </ActionButton>
        )}
      </div>
    </Card>
  );
}

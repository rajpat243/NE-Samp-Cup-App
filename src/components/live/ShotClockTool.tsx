"use client";

import { useEffect, useRef, useState } from "react";
import { Card, cn } from "@/components/ui";
import { formatShot, freshShotClock, shotPause, shotRemaining, shotReset, shotStart } from "@/lib/live/shotClock";

/** 24 second shot clock that runs on the referee's phone only. */
export function ShotClockTool() {
  const [clock, setClock] = useState(freshShotClock);
  // Only read while running (set from the tap handler), so 0 is safe for prerendering.
  const [now, setNow] = useState(0);
  const buzzed = useRef(false);

  useEffect(() => {
    if (!clock.running) return;
    const id = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(id);
  }, [clock.running]);

  const remaining = shotRemaining(clock, now);
  useEffect(() => {
    if (clock.running && remaining === 0 && !buzzed.current) {
      buzzed.current = true;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.([400, 150, 400]);
      setClock((c) => shotPause(c, Date.now()));
    }
    if (remaining > 0) buzzed.current = false;
  }, [clock.running, remaining]);

  const t = () => Date.now();
  const expired = remaining === 0;
  const low = remaining > 0 && remaining <= 5000;

  return (
    <Card className="space-y-4 px-4 py-5 text-center sm:px-6">
      <p className="text-sm font-bold tracking-wider text-muted uppercase">Shot clock</p>
      <p
        data-testid="shot-clock"
        className={cn(
          "font-mono text-[96px] leading-none font-extrabold tabular-nums",
          expired ? "text-red-500" : low ? "text-orange" : "text-text",
        )}
      >
        {formatShot(remaining)}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          data-testid="shot-toggle"
          onClick={() => {
            const n = t();
            setNow(n);
            setClock((c) => (c.running ? shotPause(c, n) : shotStart(c, n)));
          }}
          disabled={expired}
          className={cn(
            "min-h-20 touch-manipulation rounded-2xl text-2xl font-extrabold shadow-card active:scale-[0.97] disabled:opacity-40",
            clock.running ? "bg-navy text-card" : "bg-orange text-white",
          )}
        >
          {clock.running ? "Pause" : "Start"}
        </button>
        <button
          type="button"
          data-testid="shot-reset"
          onClick={() => {
            const n = t();
            setNow(n);
            setClock((c) => shotReset(c, n));
          }}
          className="min-h-20 touch-manipulation rounded-2xl border border-card-border bg-card text-2xl font-extrabold shadow-card active:scale-[0.97]"
        >
          Reset 24
        </button>
      </div>
      <p className="text-xs text-muted">Runs on this phone only. Vibrates at 0 where supported.</p>
    </Card>
  );
}

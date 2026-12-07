"use client";

import { useCallback, useEffect, useState } from "react";
import { TrophyIcon } from "@/components/icons";
import type { ChampionResult } from "@/lib/data/fan-shape";

const COLORS = ["#F2762E", "#FACC15", "#0A1F44", "#34D399", "#60A5FA", "#ffffff"];
const PIECES = 70;

/** Spread-out but repeatable "random" numbers, so render stays pure. */
const jitter = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden">
      {Array.from({ length: PIECES }, (_, i) => (
        <span
          key={i}
          className="champ-confetti absolute top-0 block"
          style={{
            left: `${jitter(i, 1) * 100}%`,
            width: `${6 + jitter(i, 2) * 6}px`,
            height: `${10 + jitter(i, 3) * 8}px`,
            background: COLORS[i % COLORS.length],
            borderRadius: i % 3 === 0 ? 999 : 2,
            animationDelay: `${jitter(i, 4) * 2.5}s`,
            animationDuration: `${3 + jitter(i, 5) * 2.5}s`,
            ["--drift" as string]: `${(jitter(i, 6) - 0.5) * 160}px`,
            ["--spin" as string]: `${360 + jitter(i, 7) * 720}deg`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Full screen popup when the final is decided: trophy, champion, final score
 * and roster. Shows once per device for each championship game; closing it
 * leaves the completed bracket, and the replay button brings it back.
 */
export function ChampionCelebration({
  result,
  center,
  players,
}: {
  result: ChampionResult;
  center: string;
  players: string[];
}) {
  const key = `champion-seen:${result.gameId}`;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(key) === "1";
    } catch {
      // storage blocked: show it every visit
    }
    // localStorage only exists in the browser, so this has to run after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!seen) setOpen(true);
  }, [key]);

  const close = useCallback(() => {
    setOpen(false);
    try {
      localStorage.setItem(key, "1");
    } catch {
      // ignore
    }
  }, [key]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mx-auto flex items-center gap-2 rounded-full border border-orange bg-orange-soft px-4 py-2 text-sm font-bold text-orange"
        data-testid="champion-replay"
      >
        <TrophyIcon size={18} /> {result.name} are the champions · Replay celebration
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="champion-title"
          className="fixed inset-0 z-50 grid place-items-center bg-[#05070d]/85 p-5 backdrop-blur-sm"
          onClick={close}
          data-testid="champion-popup"
        >
          <Confetti />
          <div
            className="champ-pop relative w-full max-w-md overflow-hidden rounded-[2rem] border-2 border-orange bg-card p-7 text-center shadow-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div aria-hidden className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-orange/25 to-transparent" />
            <div className="relative">
              <div className="champ-trophy mx-auto grid h-24 w-24 place-items-center rounded-full bg-orange text-white shadow-card">
                <TrophyIcon size={52} />
              </div>
              <p className="mt-5 text-xs font-bold tracking-[0.25em] text-orange uppercase">2027 Samp Cup Champions</p>
              <h2 id="champion-title" className="wordmark mt-2 text-4xl leading-tight break-words text-navy">
                {result.name}
              </h2>
              {(center || result.seed > 0) && (
                <p className="mt-1 text-sm font-semibold text-muted">
                  {[center, result.seed > 0 ? `${result.seed} seed` : null].filter(Boolean).join(" · ")}
                </p>
              )}

              <div className="mt-5 rounded-2xl bg-chip px-4 py-3">
                <p className="text-[11px] font-bold tracking-[0.2em] text-muted uppercase">Final</p>
                <p className="mt-1 flex items-center justify-center gap-3 text-lg font-bold">
                  <span className="text-orange tabular-nums">{result.score}</span>
                  <span className="text-muted">–</span>
                  <span className="text-muted tabular-nums">{result.opponentScore}</span>
                </p>
                <p className="text-sm text-muted">over {result.opponent}</p>
              </div>

              {players.length > 0 && (
                <ul className="mt-5 flex flex-wrap justify-center gap-2">
                  {players.map((p) => (
                    <li key={p} className="rounded-full bg-orange-soft px-3 py-1 text-sm font-semibold text-orange">
                      {p}
                    </li>
                  ))}
                </ul>
              )}

              <button
                type="button"
                autoFocus
                onClick={close}
                className="mt-7 w-full rounded-full bg-orange py-3.5 text-lg font-semibold text-white outline-none focus-visible:ring-4 focus-visible:ring-orange/30"
              >
                See the bracket
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

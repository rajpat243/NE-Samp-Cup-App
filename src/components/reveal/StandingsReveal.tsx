"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

export type RevealTeam = { seed: number; name: string; center: string; record: string };

/** Medal colors for the podium: gold, silver, bronze. */
const MEDALS = {
  1: { label: "Gold", fill: "linear-gradient(180deg, #ffe17a 0%, #f2b824 55%, #b8860b 100%)", text: "#3b2a00", ring: "#f5c542" },
  2: { label: "Silver", fill: "linear-gradient(180deg, #f4f7fb 0%, #c3ccd8 55%, #8a96a8 100%)", text: "#1c2533", ring: "#cfd7e2" },
  3: { label: "Bronze", fill: "linear-gradient(180deg, #f3b27a 0%, #cd7f32 55%, #8a4f1c 100%)", text: "#2e1704", ring: "#d98c45" },
} as const;

const ORANGE = "#f47b20";

/**
 * Click (or Space / → / Enter) reveals the next team, from the last seed up to
 * number 1. ← or Backspace hides the last one again. F toggles full screen.
 * The top three land on a gold, silver and bronze podium on the left; seeds 4
 * and lower fill a grid on the right.
 */
export function StandingsReveal({ teams, unfinished }: { teams: RevealTeam[]; unfinished: number }) {
  const total = teams.length;
  const [shown, setShown] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);

  const next = useCallback(() => setShown((n) => Math.min(total, n + 1)), [total]);
  const back = useCallback(() => setShown((n) => Math.max(0, n - 1)), []);
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ([" ", "ArrowRight", "Enter", "PageDown"].includes(e.key)) {
        e.preventDefault();
        next();
      } else if (["ArrowLeft", "Backspace", "PageUp"].includes(e.key)) {
        e.preventDefault();
        back();
      } else if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      }
    };
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [next, back, toggleFullscreen]);

  // Seeds are revealed from the bottom up: with 3 shown out of 16, seeds 14 to 16 are visible.
  const isShown = (seed: number) => seed > total - shown;
  const latest = shown > 0 ? total - shown + 1 : null;
  const bySeed = new Map(teams.map((t) => [t.seed, t]));
  const rest = teams.filter((t) => t.seed > 3);
  const half = Math.ceil(rest.length / 2);
  const columns = [rest.slice(0, half), rest.slice(half)];

  return (
    <main
      onClick={next}
      className="relative flex h-dvh w-full cursor-pointer flex-col overflow-hidden select-none"
      style={{
        background: "radial-gradient(ellipse at 50% 0%, #16233f 0%, #0a1020 55%, #05070d 100%)",
        color: "#fff",
        padding: "3vh 3vw",
      }}
    >
      <style>{`
        @keyframes rv-pop { 0% { opacity: 0; transform: translateY(1.2vh) scale(.96); } 100% { opacity: 1; transform: none; } }
        @keyframes rv-glow { 0%, 100% { box-shadow: 0 0 0 0 rgba(244,123,32,.0); } 50% { box-shadow: 0 0 3vh .4vh rgba(244,123,32,.55); } }
        @keyframes rv-rise { 0% { transform: scaleY(.2); opacity: .4; } 100% { transform: scaleY(1); opacity: 1; } }
        .rv-pop { animation: rv-pop .6s cubic-bezier(.2,.8,.2,1) both; }
        .rv-latest { animation: rv-pop .6s cubic-bezier(.2,.8,.2,1) both, rv-glow 2.2s ease-in-out .6s infinite; }
        .rv-rise { transform-origin: bottom; animation: rv-rise .8s cubic-bezier(.2,.8,.2,1) both; }
        @media (prefers-reduced-motion: reduce) { .rv-pop, .rv-latest, .rv-rise { animation: none; } }
      `}</style>

      <header className="flex items-end justify-between gap-6" style={{ marginBottom: "3vh" }}>
        <div>
          <p className="font-bold tracking-[0.3em] uppercase" style={{ color: ORANGE, fontSize: "clamp(12px, 1.8vh, 24px)" }}>
            NE Samp Cup 2027
          </p>
          <h1 className="wordmark uppercase" style={{ color: "#fff", fontSize: "clamp(32px, 7vh, 96px)", lineHeight: 1 }}>
            Playoff seeds
          </h1>
        </div>
        <div className="text-right" onClick={(e) => e.stopPropagation()}>
          {!fullscreen && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="mb-[1vh] rounded-full font-bold"
              style={{ background: "rgba(255,255,255,.1)", padding: "0.8vh 1.6vw", fontSize: "clamp(12px, 1.6vh, 20px)" }}
            >
              Full screen
            </button>
          )}
          <p className="font-bold tabular-nums" style={{ fontSize: "clamp(14px, 2.4vh, 32px)", color: "rgba(255,255,255,.7)" }}>
            {shown} / {total}
          </p>
        </div>
      </header>

      {total === 0 ? (
        <p style={{ fontSize: "3vh", color: "rgba(255,255,255,.7)" }}>No standings yet. Finish some regular season games first.</p>
      ) : (
        <div className="grid min-h-0 flex-1" style={{ gridTemplateColumns: "1fr 1.15fr", gap: "3vw" }}>
          {/* Podium: 2nd, 1st, 3rd */}
          <div className="flex min-h-0 min-w-0 items-end justify-center" style={{ gap: "1.2vw" }}>
            {([2, 1, 3] as const).map((seed) => {
              const team = bySeed.get(seed);
              if (!team) return <div key={seed} className="flex-1" />;
              return <PodiumStep key={seed} seed={seed} team={team} shown={isShown(seed)} />;
            })}
          </div>

          {/* Seeds 4 and below */}
          <div className="grid min-h-0 min-w-0" style={{ gridTemplateColumns: "1fr 1fr", gap: "1.6vw" }}>
            {columns.map((col, ci) => (
              <div key={ci} className="flex min-h-0 min-w-0 flex-col" style={{ gap: "1.4vh" }}>
                {col.map((t) => (
                  <SeedSlot key={t.seed} team={t} shown={isShown(t.seed)} latest={latest === t.seed} />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <footer
        className="flex justify-between"
        style={{ marginTop: "2vh", fontSize: "clamp(11px, 1.5vh, 18px)", color: "rgba(255,255,255,.4)" }}
      >
        <span>Click or press Space to reveal · ← to go back · F for full screen</span>
        {unfinished > 0 && <span style={{ color: ORANGE }}>{unfinished} regular season games are not final yet</span>}
      </footer>
    </main>
  );
}

function SeedSlot({ team, shown, latest }: { team: RevealTeam; shown: boolean; latest: boolean }) {
  return (
    <div
      className="flex min-h-0 flex-1 items-center rounded-[1.6vh]"
      style={{
        gap: "1.2vw",
        padding: "0 1.4vw",
        background: shown ? "rgba(255,255,255,.07)" : "transparent",
        border: shown ? `0.25vh solid ${latest ? ORANGE : "rgba(255,255,255,.12)"}` : "0.25vh dashed rgba(255,255,255,.14)",
        maxHeight: "11vh",
      }}
    >
      <span
        className="grid shrink-0 place-items-center rounded-full font-black tabular-nums"
        style={{
          width: "6vh",
          height: "6vh",
          fontSize: "3vh",
          background: shown ? ORANGE : "rgba(255,255,255,.08)",
          color: shown ? "#fff" : "rgba(255,255,255,.45)",
        }}
      >
        {team.seed}
      </span>
      {shown ? (
        <div key="shown" className={`min-w-0 flex-1 rounded-[1vh] ${latest ? "rv-latest" : "rv-pop"}`}>
          <FitText text={team.name} maxVh={3.2} minPx={12} className="font-extrabold" style={{ lineHeight: 1.1, paddingLeft: 0 }} />
          <p className="truncate" style={{ fontSize: "clamp(11px, 1.8vh, 24px)", color: "rgba(255,255,255,.6)" }}>
            {team.center ? `${team.center} · ` : ""}
            {team.record}
          </p>
        </div>
      ) : (
        <span className="font-black" style={{ fontSize: "3.2vh", color: "rgba(255,255,255,.18)" }}>
          ?
        </span>
      )}
    </div>
  );
}

function PodiumStep({ seed, team, shown }: { seed: 1 | 2 | 3; team: RevealTeam; shown: boolean }) {
  const medal = MEDALS[seed];
  const height = seed === 1 ? "44vh" : seed === 2 ? "33vh" : "25vh";
  return (
    <div className="flex min-w-0 flex-1 flex-col items-stretch" style={{ maxWidth: "14vw" }}>
      <div className="flex flex-col items-center text-center" style={{ minHeight: "16vh", justifyContent: "flex-end", paddingBottom: "1.6vh" }}>
        {shown ? (
          <div key="shown" className="rv-pop w-full">
            <p
              className="font-bold tracking-[0.25em] uppercase"
              style={{ color: medal.ring, fontSize: "clamp(11px, 1.7vh, 22px)" }}
            >
              {medal.label}
            </p>
            <FitText
              text={team.name}
              maxVh={seed === 1 ? 4.4 : 3.4}
              minPx={12}
              wrap
              className="wordmark"
              style={{ color: "#fff", lineHeight: 1.15, textShadow: `0 0 2.5vh ${medal.ring}66` }}
            />
            <p style={{ fontSize: "clamp(11px, 1.8vh, 24px)", color: "rgba(255,255,255,.65)" }}>
              {team.center ? `${team.center} · ` : ""}
              {team.record}
            </p>
          </div>
        ) : (
          <span className="font-black" style={{ fontSize: "5vh", color: "rgba(255,255,255,.18)" }}>
            ?
          </span>
        )}
      </div>
      <div
        key={shown ? "lit" : "dim"}
        className={`grid place-items-start justify-center rounded-t-[1.6vh] ${shown ? "rv-rise" : ""}`}
        style={{
          height,
          paddingTop: "2vh",
          background: shown ? medal.fill : "rgba(255,255,255,.06)",
          boxShadow: shown ? `0 0 5vh ${medal.ring}55` : "none",
          border: shown ? "none" : "0.25vh dashed rgba(255,255,255,.14)",
        }}
      >
        <span
          className="font-black tabular-nums"
          style={{ fontSize: seed === 1 ? "12vh" : "9vh", lineHeight: 1, color: shown ? medal.text : "rgba(255,255,255,.25)" }}
        >
          {seed}
        </span>
      </div>
    </div>
  );
}

/**
 * Text that shrinks its font until it fits the available width, so long team
 * names never overlap or get cut off. By default it stays on one line; with
 * `wrap` it may break between words (never inside one), stacking the words.
 */
function FitText({
  text,
  maxVh,
  minPx,
  wrap = false,
  className,
  style,
}: {
  text: string;
  maxVh: number;
  minPx: number;
  wrap?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let size = Math.max(minPx, (window.innerHeight * maxVh) / 100);
      el.style.fontSize = `${size}px`;
      while (el.scrollWidth > el.clientWidth && size > minPx) {
        size = Math.max(minPx, size - 1);
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    void document.fonts?.ready.then(fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [text, maxVh, minPx, wrap]);
  return (
    <p
      ref={ref}
      className={className}
      // A little right padding so the slanted last letter of an italic name isn't clipped.
      style={{
        width: "100%",
        whiteSpace: wrap ? "normal" : "nowrap",
        overflowWrap: "normal",
        wordBreak: "normal",
        overflow: "hidden",
        paddingInline: "0.15em",
        ...style,
      }}
    >
      {text}
    </p>
  );
}

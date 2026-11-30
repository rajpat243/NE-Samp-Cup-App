"use client";

import { useEffect, useState } from "react";

const DURATION = 2480; // ms, must match the keyframes in app/intro.css
const STORAGE_KEY = "bbIntroSeen";

/**
 * Launch animation ported from the supplied basketball-intro.html.
 * The overlay is server rendered so it covers the page from the first paint.
 * If it already played this browser session, the pre-paint script in the root
 * layout adds html.bb-skip (CSS hides it) and this component unmounts it.
 */
export function BasketballIntro() {
  const [done, setDone] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = !!sessionStorage.getItem(STORAGE_KEY);
      if (!seen) sessionStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // storage blocked: play it, it just may replay on reload
    }
    if (seen) {
      // Already hidden by html.bb-skip; drop it from the DOM right after hydration.
      const t = window.setTimeout(() => setDone(true), 0);
      return () => window.clearTimeout(t);
    }

    const root = document.documentElement;
    const fit = () => root.style.setProperty("--bb-s", String(Math.min(innerWidth / 390, innerHeight / 844)));
    fit();
    window.addEventListener("resize", fit);
    document.body.classList.add("bb-lock");

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setDone(true), reduce ? 400 : DURATION);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", fit);
      document.body.classList.remove("bb-lock");
    };
  }, []);

  useEffect(() => {
    if (done) document.body.classList.remove("bb-lock");
  }, [done]);

  if (done) return null;

  return (
    <div className="bb-intro" role="presentation" aria-hidden="true" title="Tap to skip" onClick={() => setDone(true)}>
      <div className="bb-scene">
        <div className="bb-stage">
          <div className="bb-glow" />
          <svg className="bb-court" width="390" height="844" viewBox="0 0 390 844" aria-hidden="true">
            <path d="M-620 860 Q195 716 1010 860" fill="none" stroke="#F2762E" strokeOpacity=".28" strokeWidth="3" />
            <path d="M-620 900 Q195 790 1010 900" fill="none" stroke="#F2762E" strokeOpacity=".14" strokeWidth="3" />
          </svg>
          <div className="bb-shadow" />
          <div className="bb-ball">
            <div className="bb-spin">
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <defs>
                  <radialGradient id="bbBallGrad" cx="38%" cy="32%" r="70%">
                    <stop offset="0%" stopColor="#FFA552" />
                    <stop offset="55%" stopColor="#EE7426" />
                    <stop offset="100%" stopColor="#B9500F" />
                  </radialGradient>
                </defs>
                <circle cx="50" cy="50" r="48" fill="url(#bbBallGrad)" />
                <g fill="none" stroke="#2B1407" strokeWidth="2.6" strokeLinecap="round">
                  <path d="M50 2 V98" />
                  <path d="M2 50 H98" />
                  <path d="M17 13 Q40 50 17 87" />
                  <path d="M83 13 Q60 50 83 87" />
                </g>
                <circle cx="50" cy="50" r="48" fill="none" stroke="#2B1407" strokeWidth="2" />
              </svg>
            </div>
          </div>
        </div>
      </div>
      <div className="bb-flood" />
    </div>
  );
}

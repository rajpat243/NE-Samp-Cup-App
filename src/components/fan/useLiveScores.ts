"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { applyLiveRow, type GameView, type LiveRow } from "@/lib/data/fan-shape";

/**
 * Keeps game cards' statuses and scores fresh by reading just those columns
 * straight from Supabase, instead of re-rendering the whole page on the server.
 * Polls every 10s while a game is live, every 30s while games are still to come,
 * and stops once everything is final or the tab is hidden.
 */
export function useLiveScores(initial: GameView[]): GameView[] {
  const [views, setViews] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    // The server sent a fresh list (navigation); start from it.
    setPrevInitial(initial);
    setViews(initial);
  }

  const open = views.filter((g) => g.status !== "final").map((g) => g.id);
  const anyLive = views.some((g) => g.status === "live" || g.status === "review");
  const openKey = open.join(",");

  useEffect(() => {
    if (!openKey) return;
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const ids = openKey.split(",");
    let cancelled = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      const { data, error } = await supabase
        .from("games")
        .select("id, status, period, home_score, away_score")
        .in("id", ids);
      if (cancelled || error || !data) return;
      const byId = new Map((data as LiveRow[]).map((r) => [r.id, r]));
      setViews((prev) => prev.map((v) => (byId.has(v.id) ? applyLiveRow(v, byId.get(v.id)!) : v)));
    };
    const id = window.setInterval(tick, anyLive ? 10_000 : 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [openKey, anyLive]);

  return views;
}

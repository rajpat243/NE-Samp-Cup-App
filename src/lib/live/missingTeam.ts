"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";

/** An open "team missing" alert, with the names the popup and console need. */
export type MissingAlert = {
  id: string;
  game_id: string;
  team_id: string;
  court_id: number | null;
  created_at: string;
  resolution: "announced" | "arrived" | "dismissed" | null;
  team: { name: string } | null;
  court: { name: string } | null;
  game: { slot_start: string | null } | null;
};

const SELECT =
  "id, game_id, team_id, court_id, created_at, resolution, team:teams(name), court:courts(name), game:games(slot_start)";
const POLL_MS = 5_000;

/**
 * Open missing team alerts, kept in sync over Realtime with a 5 second poll
 * whenever the channel isn't connected. Pass a game id for one game's alerts
 * (the officials' view); leave it out for every open alert (admins).
 */
export function useMissingAlerts(gameId?: string) {
  const [alerts, setAlerts] = useState<MissingAlert[]>([]);
  const [live, setLive] = useState(false);
  const liveRef = useRef(false);

  const refresh = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    let q = supabase.from("missing_team_alerts").select(SELECT).is("resolved_at", null).order("created_at");
    if (gameId) q = q.eq("game_id", gameId);
    const { data } = await q.returns<MissingAlert[]>();
    if (data) setAlerts(data);
  }, [gameId]);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const join = async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      void refresh(); // show what's open right away, before the channel connects
      if (data.session) await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      channel = supabase
        .channel(`missing-${gameId ?? "all"}-${Math.random().toString(36).slice(2)}`)
        .on(
          "postgres_changes",
          gameId
            ? { event: "*", schema: "public", table: "missing_team_alerts", filter: `game_id=eq.${gameId}` }
            : { event: "*", schema: "public", table: "missing_team_alerts" },
          () => refresh(),
        )
        .subscribe((status) => {
          const ok = status === "SUBSCRIBED";
          if (ok && !liveRef.current) refresh();
          liveRef.current = ok;
          setLive(ok);
        });
    };
    join();

    const poll = setInterval(() => {
      if (!liveRef.current && document.visibilityState === "visible") refresh();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) supabase.removeChannel(channel);
    };
  }, [gameId, refresh]);

  return { alerts, live, refresh };
}

export async function reportMissingTeam(gameId: string, teamId: string) {
  const supabase = getSupabaseBrowser();
  if (!supabase) return { error: "Not connected" };
  const { error } = await supabase.rpc("report_missing_team", { p_game: gameId, p_team: teamId });
  return { error: error?.message ?? null };
}

export async function resolveMissingTeam(alertId: string, resolution: "announced" | "arrived" | "dismissed") {
  const supabase = getSupabaseBrowser();
  if (!supabase) return { error: "Not connected" };
  const { error } = await supabase.rpc("resolve_missing_team", { p_alert: alertId, p_resolution: resolution });
  return { error: error?.message ?? null };
}

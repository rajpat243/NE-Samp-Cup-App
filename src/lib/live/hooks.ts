"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { clockRemaining } from "@/lib/tournament/clock";
import { newerGame, upsertEvent } from "./derive";
import { EVENT_COLUMNS, GAME_COLUMNS, type GameRow, type StatEvent } from "./types";

const OFFSET_REFRESH_MS = 3 * 60_000;

/**
 * Milliseconds to add to Date.now() to get the database's time. Measured with
 * the server_now RPC (half the round trip is assumed each way) and refreshed
 * every few minutes so a drifting phone clock can't skew the game clock.
 */
export function useServerOffset(): number {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    let cancelled = false;
    const measure = async () => {
      const t0 = Date.now();
      const { data, error } = await supabase.rpc("server_now");
      const t1 = Date.now();
      if (cancelled || error || typeof data !== "string") return;
      const server = Date.parse(data);
      if (!Number.isNaN(server)) setOffset(server - (t0 + t1) / 2);
    };
    measure();
    const id = setInterval(measure, OFFSET_REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);
  return offset;
}

/** Remaining time on the game clock, ticking locally (~5 times a second while running). */
export function useGameClock(
  game: Pick<GameRow, "clock_running" | "clock_anchor" | "clock_remaining_ms">,
  offset: number,
): number {
  const compute = useCallback(
    () =>
      clockRemaining(
        {
          running: game.clock_running,
          anchorMs: game.clock_anchor ? Date.parse(game.clock_anchor) : null,
          remainingMs: game.clock_remaining_ms,
        },
        Date.now() + offset,
      ),
    [game.clock_running, game.clock_anchor, game.clock_remaining_ms, offset],
  );
  const [ticked, setTicked] = useState(compute);
  useEffect(() => {
    if (!game.clock_running) return;
    const update = () => setTicked(compute());
    const first = setTimeout(update, 0);
    const id = setInterval(update, 200);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [compute, game.clock_running]);
  // A paused clock is just the stored value; only a running one needs ticking.
  return game.clock_running ? ticked : Math.max(0, game.clock_remaining_ms);
}

export type LiveState = {
  game: GameRow;
  events: StatEvent[];
  /** "live" when the Realtime channel is subscribed, otherwise "polling". */
  mode: "live" | "polling";
  /** Apply a row returned by an RPC straight away instead of waiting for Realtime. */
  applyGame: (g: GameRow) => void;
  applyEvent: (e: StatEvent) => void;
  refresh: () => Promise<void>;
};

const POLL_MS = 5_000;

/**
 * Keeps one game's row and stat events in sync. Subscribes to Realtime changes
 * for the game and its events; whenever the channel isn't subscribed it polls
 * every 5 seconds instead, and refetches once when the channel (re)connects.
 */
export function useLiveGame(initial: { game: GameRow; events: StatEvent[] }): LiveState {
  const gameId = initial.game.id;
  const [game, setGame] = useState(initial.game);
  const [events, setEvents] = useState(initial.events);
  const [mode, setMode] = useState<"live" | "polling">("polling");
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const applyGame = useCallback((g: GameRow) => setGame((cur) => newerGame(cur, g)), []);
  const applyEvent = useCallback((e: StatEvent) => setEvents((cur) => upsertEvent(cur, e)), []);

  const refresh = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const [g, ev] = await Promise.all([
      supabase.from("games").select(GAME_COLUMNS).eq("id", gameId).maybeSingle<GameRow>(),
      supabase.from("stat_events").select(EVENT_COLUMNS).eq("game_id", gameId).order("id").returns<StatEvent[]>(),
    ]);
    if (g.data) setGame((cur) => newerGame(cur, g.data!));
    if (ev.data) setEvents(ev.data);
  }, [gameId]);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    let wasLive = false;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const join = async () => {
      // Realtime checks RLS with the member's token, so hand it over before joining.
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session) await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      channel = supabase
        .channel(`game-${gameId}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${gameId}` },
          (payload) => applyGame(payload.new as GameRow),
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "stat_events", filter: `game_id=eq.${gameId}` },
          (payload) => {
            if (payload.eventType === "DELETE") refresh();
            else applyEvent(payload.new as StatEvent);
          },
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setMode("live");
            // catch anything that changed while we were connecting
            if (!wasLive) refresh();
            wasLive = true;
          } else {
            setMode("polling");
            wasLive = false;
          }
        });
    };
    join();

    const poll = setInterval(() => {
      if (modeRef.current !== "live" && document.visibilityState === "visible") refresh();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) supabase.removeChannel(channel);
    };
  }, [gameId, applyGame, applyEvent, refresh]);

  return { game, events, mode, applyGame, applyEvent, refresh };
}

/** Wraps an async action so it can't run twice at once (no double taps). */
export function useBusy() {
  const [busy, setBusy] = useState<string | null>(null);
  const ref = useRef(false);
  const run = useCallback(async <T,>(key: string, fn: () => Promise<T>): Promise<T | undefined> => {
    if (ref.current) return undefined;
    ref.current = true;
    setBusy(key);
    try {
      return await fn();
    } finally {
      ref.current = false;
      setBusy(null);
    }
  }, []);
  return { busy, run };
}

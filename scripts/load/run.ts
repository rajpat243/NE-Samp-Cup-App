/**
 * Crowd simulation for game day. Targets whatever Supabase + app you point it at.
 *
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... APP_URL=http://localhost:3007 \
 *   USERS=250 RAMP_S=60 STEADY_S=180 npm run load:test
 *
 * Every simulated person signs in (password grant, through @supabase/ssr so the
 * app's auth cookies are produced exactly as in the browser), then for STEADY_S:
 *  - polls open game scores every POLL_S seconds (like the Games page),
 *  - FOLLOW_PCT of them follow one live game over Realtime (games + stat_events),
 *    falling back to 5s polling when not SUBSCRIBED (like useLiveGame),
 *  - loads an app page every PAGE_S seconds with their cookies (if APP_URL is set).
 * Meanwhile the two scorekeepers of each live game score through the real RPCs.
 * The service role key is only used to look up crews and rosters before the run.
 * Uses the fake test event accounts (npm run seed:test). Never point it at production
 * without checking plan limits first.
 */
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const env = (k: string, d?: string) => {
  const v = process.env[k] ?? d;
  if (v === undefined) throw new Error(`Set ${k}`);
  return v;
};
const URL_ = env("SUPABASE_URL");
const ANON = env("SUPABASE_ANON_KEY");
const SERVICE = env("SUPABASE_SERVICE_ROLE_KEY");
const APP = process.env.APP_URL ?? "";
const USERS = Number(env("USERS", "250"));
const RAMP_S = Number(env("RAMP_S", "60"));
const STEADY_S = Number(env("STEADY_S", "180"));
const POLL_S = Number(env("POLL_S", "10"));
const PAGE_S = Number(env("PAGE_S", "30"));
const FOLLOW_PCT = Number(env("FOLLOW_PCT", "0.45"));
const SCORE_EVERY_S = Number(env("SCORE_EVERY_S", "4"));
const PLAYER_PW = env("TEST_PLAYER_PASSWORD", "TestPlayer-2027");
const OFFICIAL_PW = env("TEST_OFFICIAL_PASSWORD", "TestOfficial-2027");
const APP_PID = process.env.APP_PID ? Number(process.env.APP_PID) : null;
const DB_CONTAINER = process.env.DB_CONTAINER ?? "";
const RT_CONTAINER = process.env.RT_CONTAINER ?? "";
const LABEL = env("LABEL", `${USERS} users`);
const OUT = process.env.OUT ?? "";
const EMAIL = (id: string) => `${id}@members.sampcup.com`;

// ---------- stats helpers ----------
const samples: Record<string, number[]> = {};
const counts: Record<string, number> = {};
const add = (k: string, ms: number) => (samples[k] ??= []).push(ms);
const inc = (k: string, n = 1) => (counts[k] = (counts[k] ?? 0) + n);
const pct = (k: string, p: number) => {
  const a = [...(samples[k] ?? [])].sort((x, y) => x - y);
  if (!a.length) return NaN;
  return Math.round(a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))]);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now();
async function timed<T>(k: string, f: () => PromiseLike<T>): Promise<T> {
  const t = now();
  try {
    return await f();
  } finally {
    add(k, now() - t);
  }
}

// ---------- sign in through @supabase/ssr so we get the app's cookies ----------
type Member = { id: string; client: SupabaseClient; cookies: Map<string, string> };
async function signIn(bkms: string, password: string): Promise<Member | null> {
  const jar = new Map<string, string>();
  const client = createServerClient(URL_, ANON, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const t = now();
  const { error } = await client.auth.signInWithPassword({ email: EMAIL(bkms), password });
  add("signin", now() - t);
  if (error) {
    inc(error.status === 429 ? "signin_429" : "signin_failed");
    if (!counts.first_signin_error) {
      counts.first_signin_error = 1;
      console.log(`  first sign in error: ${error.status} ${error.message}`);
    }
    return null;
  }
  inc("signin_ok");
  return { id: bkms, client, cookies: jar };
}

// ---------- resource sampling ----------
const peaks = { appCpu: 0, appRssMb: 0, db: "", dbCpu: 0, rt: "", rtCpu: 0 };
function cpuTicks(pid: number) {
  const f = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ");
  return Number(f[11]) + Number(f[12]);
}
function startSampling() {
  let last = APP_PID ? cpuTicks(APP_PID) : 0;
  let lastT = now();
  const a = setInterval(() => {
    if (!APP_PID) return;
    try {
      const t = cpuTicks(APP_PID);
      const cpu = ((t - last) / 100 / ((now() - lastT) / 1000)) * 100;
      last = t;
      lastT = now();
      peaks.appCpu = Math.max(peaks.appCpu, Math.round(cpu));
      const rss = Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${APP_PID}/status`, "utf8"))?.[1] ?? 0) / 1024;
      peaks.appRssMb = Math.max(peaks.appRssMb, Math.round(rss));
    } catch {
      /* process gone */
    }
  }, 1000);
  const d = setInterval(() => {
    for (const [name, key] of [
      [DB_CONTAINER, "db"],
      [RT_CONTAINER, "rt"],
    ] as const) {
      if (!name) continue;
      try {
        const line = execFileSync("docker", ["stats", "--no-stream", "--format", "{{.CPUPerc}} {{.MemUsage}}", name], {
          encoding: "utf8",
          timeout: 4000,
        }).trim();
        const cpu = parseFloat(line);
        if (key === "db" && cpu >= peaks.dbCpu) [peaks.dbCpu, peaks.db] = [cpu, line];
        if (key === "rt" && cpu >= peaks.rtCpu) [peaks.rtCpu, peaks.rt] = [cpu, line];
      } catch {
        /* docker busy */
      }
    }
  }, 5000);
  return () => {
    clearInterval(a);
    clearInterval(d);
  };
}

async function main() {
  const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  const { data: games } = await admin
    .from("games")
    .select("id, status, court_id, home_team_id, away_team_id, clock_running")
    .neq("status", "final");
  const open = (games ?? []).map((g) => g.id);
  const live = (games ?? []).filter((g) => ["half1", "half2", "overtime"].includes(g.status));
  if (!live.length) throw new Error("No live games to score. Run npm run seed:test first.");
  const { data: crew } = await admin.from("court_officials").select("court_id, duty, profiles(bkms_id)");
  const { data: rosters } = await admin.from("team_members").select("team_id, profile_id");
  console.log(`${LABEL}: ${open.length} open games, ${live.length} live, ramp ${RAMP_S}s, steady ${STEADY_S}s`);

  const stopSampling = startSampling();

  // ---- scorekeepers ----
  type Keeper = { game: (typeof live)[number]; stats: Member; clock: Member };
  const keepers: Keeper[] = [];
  for (const g of live) {
    const on = (crew ?? []).filter((c) => c.court_id === g.court_id);
    const id = (duty: string) => (on.find((c) => c.duty === duty)?.profiles as unknown as { bkms_id: string })?.bkms_id;
    const statsId = id("stats");
    const clockId = id("clock") ?? statsId;
    if (!statsId) continue;
    const [stats, clock] = await Promise.all([signIn(statsId, OFFICIAL_PW), signIn(clockId!, OFFICIAL_PW)]);
    if (stats && clock) keepers.push({ game: g, stats, clock });
  }
  console.log(`  ${keepers.length} games have both keepers signed in`);

  // ---- crowd sign in (ramp) ----
  const players = Array.from({ length: 120 }, (_, i) => String(770001 + i));
  const people: Member[] = [];
  const rampStart = now();
  await Promise.all(
    Array.from({ length: USERS }, async (_, i) => {
      await sleep((RAMP_S * 1000 * i) / USERS);
      const m = await signIn(players[i % players.length], PLAYER_PW);
      if (m) people.push(m);
    }),
  );
  console.log(`  ramp done in ${Math.round((now() - rampStart) / 1000)}s: ${people.length}/${USERS} signed in`);

  const stopAt = now() + STEADY_S * 1000;
  const running = () => now() < stopAt;
  const created = new Map<number, number>(); // event id -> created_at ms
  const received = new Map<number, number>(); // event id -> subscribers who got it

  // ---- scorers ----
  const scorers = keepers.map(async (k, gi) => {
    const players = (rosters ?? []).filter((r) => r.team_id === k.game.home_team_id || r.team_id === k.game.away_team_id);
    if (!k.game.clock_running) {
      const r = await timed("rpc", () => k.clock.client.rpc("clock_start", { p_game: k.game.id }));
      if (r.error) inc("rpc_errors");
    }
    let n = 0;
    await sleep(gi * 500);
    while (running()) {
      n++;
      const pick = players[Math.floor(Math.random() * players.length)];
      const roll = Math.random();
      const [kind, value] = roll < 0.55 ? ["pts", 1 + Math.floor(Math.random() * 3)] : roll < 0.75 ? ["reb", 1] : roll < 0.87 ? ["stl", 1] : roll < 0.97 ? ["blk", 1] : ["pf", 1];
      const r = await timed("rpc", () =>
        k.stats.client.rpc("record_stat", { p_game: k.game.id, p_player: pick.profile_id, p_kind: kind, p_value: value }),
      );
      if (r.error) {
        inc("rpc_errors");
        if (!counts.first_rpc_error) {
          counts.first_rpc_error = 1;
          console.log(`  first rpc error: ${r.error.message}`);
        }
      } else if (r.data) {
        const ev = r.data as { id: number; created_at: string };
        created.set(ev.id, Date.parse(ev.created_at));
        inc("events");
      }
      // clock keeper: a timeout once, a pause/resume now and then
      if (n === 10) {
        const t = await timed("rpc", () => k.clock.client.rpc("call_timeout", { p_game: k.game.id, p_team: k.game.home_team_id }));
        if (t.error) inc("rpc_errors");
        await sleep(3000);
        const s = await timed("rpc", () => k.clock.client.rpc("clock_start", { p_game: k.game.id }));
        if (s.error) inc("rpc_errors");
      } else if (n % 15 === 0) {
        await timed("rpc", () => k.clock.client.rpc("clock_pause", { p_game: k.game.id }));
        await timed("rpc", () => k.clock.client.rpc("clock_start", { p_game: k.game.id }));
      }
      await sleep(SCORE_EVERY_S * 1000 * (0.75 + Math.random() * 0.5));
    }
  });

  // ---- crowd ----
  const pages = ["/games", "/home", "/leaders", ...live.map((g) => `/games/${g.id}`)];
  const crowd = people.map(async (m, i) => {
    const follows = i < Math.round(people.length * FOLLOW_PCT);
    const game = live[i % live.length];
    let subscribed = false;
    let channel: ReturnType<SupabaseClient["channel"]> | null = null;
    if (follows) {
      const { data } = await m.client.auth.getSession();
      if (data.session) await m.client.realtime.setAuth(data.session.access_token);
      channel = m.client
        .channel(`game-${game.id}-${i}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${game.id}` }, () =>
          inc("rt_game_updates"),
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "stat_events", filter: `game_id=eq.${game.id}` },
          (payload) => {
            const ev = payload.new as { id?: number; created_at?: string };
            if (!ev?.id || !ev.created_at) return;
            add("delivery", now() - Date.parse(ev.created_at));
            received.set(ev.id, (received.get(ev.id) ?? 0) + 1);
          },
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            if (!subscribed) inc("rt_subscribed");
            subscribed = true;
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            // CLOSED at the end is our own removeChannel, not a drop
            if (running()) {
              if (subscribed) inc("rt_dropped");
              else inc(`rt_${status.toLowerCase()}`);
            }
            subscribed = false;
          }
        });
    }
    const cookie = [...m.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    let nextPoll = now() + Math.random() * POLL_S * 1000;
    let nextPage = now() + Math.random() * PAGE_S * 1000;
    let nextFallback = now() + 5000;
    while (running()) {
      const t = now();
      if (t >= nextPoll) {
        nextPoll = t + POLL_S * 1000;
        const r = await timed("poll", () =>
          m.client.from("games").select("id, status, period, home_score, away_score").in("id", open),
        );
        if (r.error) inc("poll_errors");
      }
      if (follows && !subscribed && t >= nextFallback) {
        nextFallback = t + 5000;
        inc("fallback_polls");
        await timed("fallback", () => m.client.from("stat_events").select("id").eq("game_id", game.id));
      }
      if (APP && t >= nextPage) {
        nextPage = t + PAGE_S * 1000;
        const path = pages[Math.floor(Math.random() * pages.length)];
        try {
          const res = await timed("page", () => fetch(APP + path, { headers: { cookie }, redirect: "manual" }));
          await res.arrayBuffer();
          if (res.status !== 200) {
            inc("page_errors");
            inc(`page_${res.status}`);
          } else inc("page_ok");
        } catch {
          inc("page_errors");
        }
      }
      await sleep(250);
    }
    if (channel) await m.client.removeChannel(channel);
  });

  await Promise.all([...scorers, ...crowd]);
  // leave the live games paused
  for (const k of keepers) await k.clock.client.rpc("clock_pause", { p_game: k.game.id });
  stopSampling();

  const followers = Math.round(people.length * FOLLOW_PCT);
  const perEvent = [...created.keys()].map((id) => received.get(id) ?? 0);
  const avgReceivers = perEvent.length ? perEvent.reduce((a, b) => a + b, 0) / perEvent.length : 0;
  const row = {
    label: LABEL,
    signins: `${counts.signin_ok ?? 0} ok / ${counts.signin_failed ?? 0} failed / ${counts.signin_429 ?? 0} rate limited (p50 ${pct("signin", 50)} ms, p95 ${pct("signin", 95)} ms)`,
    poll: `p50 ${pct("poll", 50)} ms, p95 ${pct("poll", 95)} ms, ${samples.poll?.length ?? 0} reads, ${counts.poll_errors ?? 0} errors`,
    rpc: `p50 ${pct("rpc", 50)} ms, p95 ${pct("rpc", 95)} ms, ${samples.rpc?.length ?? 0} calls, ${counts.rpc_errors ?? 0} errors`,
    realtime: `${counts.rt_subscribed ?? 0}/${followers} subscribed, ${(counts.rt_channel_error ?? 0) + (counts.rt_timed_out ?? 0) + (counts.rt_closed ?? 0)} failed, ${counts.rt_dropped ?? 0} dropped, ${counts.fallback_polls ?? 0} fallback polls`,
    delivery: `p50 ${pct("delivery", 50)} ms, p95 ${pct("delivery", 95)} ms, max ${pct("delivery", 100)} ms; ${counts.events ?? 0} events, avg ${avgReceivers.toFixed(1)} of ~${(followers / Math.max(1, live.length)).toFixed(0)} followers per game got each`,
    pages: APP
      ? `p50 ${pct("page", 50)} ms, p95 ${pct("page", 95)} ms, ${counts.page_ok ?? 0} ok, ${counts.page_errors ?? 0} errors${Object.keys(counts).filter((k) => /^page_\d/.test(k)).map((k) => ` (${k.slice(5)}: ${counts[k]})`).join("")}`
      : "not tested",
    peak: `app CPU ${peaks.appCpu}% (100% = one core), RSS ${peaks.appRssMb} MB; Postgres ${peaks.db || "n/a"}; Realtime ${peaks.rt || "n/a"}`,
  };
  console.log(JSON.stringify(row, null, 2));
  if (OUT) writeFileSync(OUT, JSON.stringify(row, null, 2));
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

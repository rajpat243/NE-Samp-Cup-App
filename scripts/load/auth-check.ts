/**
 * Confirms a signed in player's requests run with the player's permissions
 * (row level security), before trusting load test numbers from an environment.
 *
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... npx tsx scripts/load/auth-check.ts
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL!;
const anon = process.env.SUPABASE_ANON_KEY!;
const c = createClient(url, anon, { auth: { persistSession: false } });

async function main() {
  const { data, error } = await c.auth.signInWithPassword({ email: "770001@members.sampcup.com", password: "TestPlayer-2027" });
  if (error || !data.session) throw new Error(`sign in failed: ${error?.status} ${error?.message}`);
  const role = JSON.parse(Buffer.from(data.session.access_token.split(".")[1], "base64url").toString()).role;
  console.log("token role:", role);
  // my_role() reads auth.uid(): "player" means the request ran as this member;
  // null means the user's identity was dropped (e.g. a secret key in the apikey header).
  const me = await c.rpc("my_role");
  console.log("database sees caller as:", me.error ? `error ${me.error.code}` : JSON.stringify(me.data));
  const log = await c.from("activity_log").select("id").limit(3);
  console.log("player reads activity_log (admins only):", log.error ? `blocked (${log.error.code})` : `${log.data.length} rows`);
  const settings = await c.from("app_settings").select("bracket_revealed").limit(1);
  console.log("player reads app_settings (allowed):", settings.error ? `error ${settings.error.code}` : `${settings.data.length} rows`);
  const promote = await c.rpc("set_member_role", { p_profile: data.user.id, p_role: "admin" });
  console.log("player tries to make themselves admin:", promote.error ? `refused (${promote.error.code})` : "ALLOWED: user tokens are not being respected");
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { supabasePublicEnv } from "./env";

/**
 * Supabase client for Server Components and Server Functions, acting as the
 * signed in member (RLS applies). Returns null when Supabase isn't configured.
 */
export async function createSupabaseServer() {
  // Read cookies first so pages using this are always rendered per request,
  // even in builds where Supabase isn't configured.
  const cookieStore = await cookies();
  // supabase-js reads Date.now() while loading the session; mark this as
  // request time so Cache Components doesn't treat it as prerendered.
  await connection();
  const env = supabasePublicEnv();
  if (!env) return null;
  return createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read only.
          // The proxy refreshes the session cookies on every request instead.
        }
      },
    },
  });
}

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabasePublicEnv } from "./env";

/**
 * Supabase client for Server Components and Server Functions, acting as the
 * signed in member (RLS applies). Returns null when Supabase isn't configured.
 */
export async function createSupabaseServer() {
  // Read cookies first so pages using this are always rendered per request,
  // even in builds where Supabase isn't configured.
  const cookieStore = await cookies();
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

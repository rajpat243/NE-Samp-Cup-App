import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Service role client. Bypasses RLS, so it must never reach the browser.
 * Only use it in Server Functions or Route Handlers after checking the caller is an admin.
 */
export function createSupabaseAdmin(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("The Supabase admin client can only be used on the server.");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabasePublicEnv } from "./env";

let browserClient: SupabaseClient | null = null;

/** Browser client (Realtime subscriptions, client side reads). Null if not configured. */
export function getSupabaseBrowser(): SupabaseClient | null {
  if (browserClient) return browserClient;
  const env = supabasePublicEnv();
  if (!env) return null;
  browserClient = createBrowserClient(env.url, env.anonKey);
  return browserClient;
}

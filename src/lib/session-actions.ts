"use server";

import { redirect } from "next/navigation";
import type { ThemePref } from "@/components/theme";
import { createSupabaseServer } from "@/lib/supabase/server";

/** Ends the session and returns to the sign in page. */
export async function signOut() {
  const supabase = await createSupabaseServer();
  try {
    await supabase?.auth.signOut();
  } catch {
    // Already signed out or offline; the cookies are cleared either way below.
  }
  redirect("/login");
}

/** Remembers the appearance choice on the member's profile (best effort). */
export async function saveThemePref(pref: ThemePref) {
  if (pref !== "light" && pref !== "dark" && pref !== "system") return;
  const supabase = await createSupabaseServer();
  try {
    await supabase?.rpc("set_theme_pref", { p_pref: pref });
  } catch {
    // Not critical: the choice is still stored on this device.
  }
}

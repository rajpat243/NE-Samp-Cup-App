"use server";

import { redirect } from "next/navigation";
import { bkmsEmail, normalizeBkmsId } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";
import { signInErrorMessage } from "@/lib/signin-errors";

export type SignInState = { error: string | null; bkmsId: string };

/**
 * Server sign-in. Only used when the browser can't reach Supabase directly
 * (LoginForm signs in from the phone first, so the rate limit counts per phone).
 */
export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const rawId = String(formData.get("bkmsId") ?? "");
  const password = String(formData.get("password") ?? "");
  const id = normalizeBkmsId(rawId);

  if (!id) return { error: "Enter your BKMS ID (letters and numbers only).", bkmsId: rawId };
  if (!password) return { error: "Enter your password.", bkmsId: rawId };

  const supabase = await createSupabaseServer();
  if (!supabase) return { error: "Sign in isn't available right now. Please try again later.", bkmsId: rawId };

  try {
    const { error } = await supabase.auth.signInWithPassword({ email: bkmsEmail(id), password });
    if (error) return { error: signInErrorMessage(error), bkmsId: rawId };
  } catch {
    return { error: "Couldn't reach the server. Check your connection and try again.", bkmsId: rawId };
  }

  redirect("/home");
}

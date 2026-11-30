"use server";

import { redirect } from "next/navigation";
import { bkmsEmail, normalizeBkmsId } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";

export type SignInState = { error: string | null; bkmsId: string };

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
    if (error) {
      const wrongCredentials = error.status === 400 || /invalid login credentials/i.test(error.message);
      const unreachable = !error.status || error.name === "AuthRetryableFetchError";
      return {
        error: wrongCredentials
          ? "BKMS ID or password is incorrect."
          : unreachable
            ? "Couldn't reach the server. Check your connection and try again."
            : "Couldn't sign you in right now. Please try again.",
        bkmsId: rawId,
      };
    }
  } catch {
    return { error: "Couldn't reach the server. Check your connection and try again.", bkmsId: rawId };
  }

  redirect("/home");
}

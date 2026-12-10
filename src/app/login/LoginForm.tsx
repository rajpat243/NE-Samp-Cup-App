"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EyeIcon, EyeOffIcon } from "@/components/icons";
import { bkmsEmail, normalizeBkmsId } from "@/lib/auth";
import { signInErrorMessage } from "@/lib/signin-errors";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { signIn } from "./actions";

function SubmitButton({ pending }: { pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="w-full rounded-2xl bg-orange py-4 text-lg font-bold text-white transition-opacity disabled:opacity-70"
    >
      {pending ? "Signing in…" : "Sign in"}
    </button>
  );
}

/**
 * Signs in straight from the phone to Supabase, so Supabase's sign-in rate
 * limit counts each phone (or each venue network) separately instead of every
 * sign-in coming from the app's server. The session is stored in cookies the
 * server reads on the next request. Falls back to the server sign-in if the
 * browser client isn't configured.
 */
export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [bkmsId, setBkmsId] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [navigating, startTransition] = useTransition();
  const pending = busy || navigating;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const form = new FormData(e.currentTarget);
    const rawId = String(form.get("bkmsId") ?? "");
    const password = String(form.get("password") ?? "");
    setBkmsId(rawId);
    const id = normalizeBkmsId(rawId);
    if (!id) return setError("Enter your BKMS ID (letters and numbers only).");
    if (!password) return setError("Enter your password.");

    setBusy(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowser();
      if (supabase) {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: bkmsEmail(id), password });
        if (authError) {
          setError(signInErrorMessage(authError));
          return;
        }
        startTransition(() => {
          router.replace("/home");
          router.refresh();
        });
        return;
      }
      // Not configured in the browser: use the server sign-in (it redirects on success).
      const result = await signIn({ error: null, bkmsId: rawId }, form);
      if (result?.error) setError(result.error);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const field =
    "w-full rounded-2xl border border-card-border bg-card px-4 py-3.5 text-base text-text placeholder:text-muted focus:border-orange focus:outline-none";

  return (
    <form onSubmit={onSubmit} className="mt-6 w-full space-y-4" noValidate>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-navy">BKMS ID</span>
        <input
          name="bkmsId"
          inputMode="numeric"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          defaultValue={bkmsId}
          placeholder="e.g. 587269"
          aria-invalid={!!error}
          aria-describedby={error ? "login-error" : undefined}
          className={field}
        />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-navy">Password</span>
        <span className="relative block">
          <input
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            placeholder="Password"
            aria-invalid={!!error}
            className={`${field} pr-12`}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted"
          >
            {show ? <EyeIcon size={22} /> : <EyeOffIcon size={22} />}
          </button>
        </span>
      </label>
      {error && (
        <p id="login-error" role="alert" className="rounded-2xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange">
          {error}
        </p>
      )}
      <SubmitButton pending={pending} />
    </form>
  );
}

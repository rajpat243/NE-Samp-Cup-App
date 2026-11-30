"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { EyeIcon, EyeOffIcon } from "@/components/icons";
import { signIn, type SignInState } from "./actions";

const INITIAL: SignInState = { error: null, bkmsId: "" };

function SubmitButton() {
  const { pending } = useFormStatus();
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

export function LoginForm() {
  const [state, action] = useActionState(signIn, INITIAL);
  const [show, setShow] = useState(false);
  const field =
    "w-full rounded-2xl border border-card-border bg-card px-4 py-3.5 text-base text-text placeholder:text-muted focus:border-orange focus:outline-none";

  return (
    <form action={action} className="mt-8 w-full space-y-4" noValidate>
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
          defaultValue={state.bkmsId}
          placeholder="e.g. 587269"
          aria-invalid={!!state.error}
          aria-describedby={state.error ? "login-error" : undefined}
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
            aria-invalid={!!state.error}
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
      {state.error && (
        <p id="login-error" role="alert" className="rounded-2xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange">
          {state.error}
        </p>
      )}
      <SubmitButton />
    </form>
  );
}

"use client";

import { useState } from "react";
import { EyeIcon, EyeOffIcon } from "@/components/icons";

/** Layout only. Sign in is wired to Supabase Auth in the auth PR. */
export function LoginForm() {
  const [show, setShow] = useState(false);
  const field =
    "w-full rounded-2xl border border-card-border bg-card px-4 py-3.5 text-base text-text placeholder:text-muted focus:border-orange focus:outline-none";

  return (
    <form className="mt-8 w-full space-y-4" onSubmit={(e) => e.preventDefault()}>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-navy">BKMS ID</span>
        <input name="bkmsId" inputMode="numeric" autoComplete="username" placeholder="e.g. 587269" className={field} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-navy">Password</span>
        <span className="relative block">
          <input
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Password"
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
      <button type="submit" className="w-full rounded-2xl bg-orange py-4 text-lg font-bold text-white">
        Sign in
      </button>
    </form>
  );
}

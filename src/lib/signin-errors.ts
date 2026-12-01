/** Turns a Supabase sign-in error into a message for members. Shared by the browser and server sign-in paths. */
export function signInErrorMessage(error: { status?: number; name?: string; message?: string } | null | undefined): string {
  if (!error) return "Couldn't sign you in right now. Please try again.";
  if (error.status === 429 || /rate limit/i.test(error.message ?? ""))
    return "Lots of people are signing in right now. Wait a few seconds and try again.";
  if (error.status === 400 || /invalid login credentials/i.test(error.message ?? "")) return "BKMS ID or password is incorrect.";
  if (!error.status || error.name === "AuthRetryableFetchError")
    return "Couldn't reach the server. Check your connection and try again.";
  return "Couldn't sign you in right now. Please try again.";
}

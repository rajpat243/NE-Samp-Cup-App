import { signOut } from "@/lib/session-actions";
import { LogoutIcon } from "./icons";

/** Full width "Log out" button; signs out on the server and returns to sign in. */
export function SignOutButton() {
  return (
    <form action={signOut}>
      <button
        type="submit"
        className="flex w-full items-center justify-center gap-3 rounded-3xl bg-[#0b2265] py-4 text-lg font-semibold text-white"
      >
        <LogoutIcon size={22} /> Log out
      </button>
    </form>
  );
}

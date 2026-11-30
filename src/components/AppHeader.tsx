import Link from "next/link";
import { AvatarMenu } from "./AvatarMenu";
import { TopNav } from "./Nav";
import { ThemeToggle } from "./ThemeToggle";

/**
 * Top bar: initials menu on the left, "SAMP CUP" wordmark in the middle, theme
 * button on the right. On desktop the main nav sits under the wordmark.
 */
export function AppHeader({ initials = "SC" }: { initials?: string }) {
  return (
    <header className="mx-auto w-full max-w-5xl px-4 pt-[max(env(safe-area-inset-top),1rem)] sm:px-6">
      <div className="grid grid-cols-[3rem_1fr_3rem] items-center py-2">
        <AvatarMenu initials={initials} />
        <Link href="/home" className="justify-self-center">
          <span className="wordmark text-[34px] sm:text-[40px]">SAMP CUP</span>
        </Link>
        <div className="justify-self-end">
          <ThemeToggle />
        </div>
      </div>
      <div className="mt-2 flex justify-center">
        <TopNav />
      </div>
    </header>
  );
}

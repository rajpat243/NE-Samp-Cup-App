import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getCurrentMember } from "@/lib/member";
import { TopNav } from "./Nav";
import { ProfileThemeSync } from "./theme";
import { ThemeToggle } from "./ThemeToggle";

/** Applies the member's saved theme on a new device. Renders nothing. */
async function MemberThemeSync() {
  const member = await getCurrentMember();
  return member ? <ProfileThemeSync pref={member.themePref} /> : null;
}

/**
 * Top bar on a card coloured band with a bottom border, so it reads as separate
 * from the page. Samp Cup logo on the left (links to your profile), "SAMP CUP"
 * wordmark in the middle (back to Home, My Team tab), theme button on the right. Profile and log out live in the Home
 * page's Profile tab. On desktop the main nav sits under the wordmark.
 */
export function AppHeader() {
  return (
    <header className="w-full border-b border-card-border bg-card shadow-[0_1px_8px_rgba(11,34,101,0.06)]">
      <div className="mx-auto w-full max-w-5xl px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2 sm:px-6">
        <div className="grid grid-cols-[3rem_1fr_3rem] items-center py-2">
          <Link href="/profile" aria-label="My profile" className="block h-12 w-12">
            <Image src="/brand/samp-cup-badge.png" alt="Samp Cup 2027" width={96} height={96} priority className="h-12 w-12 object-contain" />
          </Link>
          <Suspense fallback={null}>
            <MemberThemeSync />
          </Suspense>
          <Link href="/home?tab=team" aria-label="Home, My Team" className="justify-self-center">
            <span className="wordmark text-[34px] sm:text-[40px]">SAMP CUP</span>
          </Link>
          <div className="justify-self-end">
            <ThemeToggle />
          </div>
        </div>
        <div className="flex justify-center">
          {/* usePathname needs a boundary on dynamic routes; desktop only, so no placeholder */}
          <Suspense fallback={null}>
            <TopNav />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

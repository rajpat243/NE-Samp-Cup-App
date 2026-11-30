import Link from "next/link";
import { Suspense } from "react";
import { getCurrentMember } from "@/lib/member";
import { AvatarMenu } from "./AvatarMenu";
import { TopNav } from "./Nav";
import { ProfileThemeSync } from "./theme";
import { ThemeToggle } from "./ThemeToggle";

async function MemberAvatar() {
  const member = await getCurrentMember();
  return (
    <>
      <AvatarMenu initials={member?.initials || "SC"} role={member?.role ?? null} />
      {member && <ProfileThemeSync pref={member.themePref} />}
    </>
  );
}

/** Same size as the avatar so the header doesn't shift while the member loads. */
function AvatarPlaceholder() {
  return <span aria-hidden className="block h-11 w-11 rounded-full bg-avatar" />;
}

/**
 * Top bar on a card coloured band with a bottom border, so it reads as separate
 * from the page. Initials menu on the left, "SAMP CUP" wordmark in the middle, theme
 * button on the right. On desktop the main nav sits under the wordmark.
 */
export function AppHeader() {
  return (
    <header className="w-full border-b border-card-border bg-card shadow-[0_1px_8px_rgba(11,34,101,0.06)]">
      <div className="mx-auto w-full max-w-5xl px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2 sm:px-6">
        <div className="grid grid-cols-[3rem_1fr_3rem] items-center py-2">
          <Suspense fallback={<AvatarPlaceholder />}>
            <MemberAvatar />
          </Suspense>
          <Link href="/home" className="justify-self-center">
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

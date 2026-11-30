"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BracketIcon, CalendarIcon, HomeIcon, TrophyIcon } from "./icons";
import { cn } from "./ui";

const ITEMS = [
  { href: "/home", label: "Home", Icon: HomeIcon },
  { href: "/games", label: "Games", Icon: CalendarIcon },
  { href: "/leaders", label: "Leaders", Icon: TrophyIcon },
  { href: "/playoffs", label: "Playoffs", Icon: BracketIcon },
] as const;

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

/** Fixed bottom bar on phones and tablets. */
export function BottomNav() {
  const isActive = useIsActive();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-nav-border bg-nav pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {ITEMS.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[13px] font-semibold",
                  active ? "text-orange" : "text-nav-idle",
                )}
              >
                <Icon size={26} strokeWidth={active ? 2.4 : 2} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Inline links in the header on desktop. */
export function TopNav() {
  const isActive = useIsActive();
  return (
    <nav aria-label="Main" className="hidden lg:block">
      <ul className="flex gap-1">
        {ITEMS.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full px-4 py-2 font-semibold",
                  active ? "bg-orange-soft text-orange" : "text-nav-idle hover:text-text",
                )}
              >
                <Icon size={20} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

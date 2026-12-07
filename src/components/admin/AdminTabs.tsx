"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/components/ui";

export const ADMIN_TABS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/schedule", label: "Schedule" },
  { href: "/admin/courts", label: "Courts" },
  { href: "/admin/teams", label: "Teams" },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/standings", label: "Standings" },
  { href: "/admin/playoffs", label: "Playoffs" },
  { href: "/admin/announcements", label: "Announce" },
  { href: "/admin/smruti-bhet", label: "Smruti bhet" },
  { href: "/admin/content", label: "Content" },
  { href: "/admin/activity", label: "Activity" },
  { href: "/admin/cleanup", label: "Cleanup" },
];

/** Scrollable pill tabs for the admin sections. Keeps the active tab in view on phones. */
export function AdminTabs() {
  const pathname = usePathname();
  const active = ADMIN_TABS.slice()
    .sort((a, b) => b.href.length - a.href.length)
    .find((t) => (t.href === "/admin" ? pathname === "/admin" || pathname.startsWith("/admin/game") : pathname.startsWith(t.href)));
  const ref = useRef<HTMLAnchorElement>(null);
  const navRef = useRef<HTMLElement>(null);
  // Center the active tab by scrolling the tab strip only; scrollIntoView would also shift the page sideways.
  useEffect(() => {
    const nav = navRef.current;
    const tab = ref.current;
    if (nav && tab) nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
  }, [pathname]);

  return (
    <nav ref={navRef} aria-label="Admin sections" className="relative -mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-2">
        {ADMIN_TABS.map((t) => {
          const on = t === active;
          return (
            <li key={t.href}>
              <Link
                ref={on ? ref : undefined}
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "block rounded-full border px-4 py-2 text-sm font-semibold whitespace-nowrap shadow-card",
                  on ? "border-orange bg-orange-soft text-orange" : "border-card-border bg-card text-text hover:bg-chip",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

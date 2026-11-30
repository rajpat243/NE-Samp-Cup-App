"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/lib/session-actions";
import type { MemberRole } from "@/lib/auth";
import { CalendarIcon, LogoutIcon, ShieldIcon, UserIcon, UsersIcon } from "./icons";

/** Extra links for staff, by role. Admins can also score any game. */
function roleLinks(role: MemberRole | null) {
  const links: { href: string; label: string; icon: React.ReactNode }[] = [];
  if (role === "admin") links.push({ href: "/admin", label: "Admin", icon: <ShieldIcon size={20} className="text-muted" /> });
  if (role === "scorekeeper" || role === "admin")
    links.push({ href: "/scorekeeper", label: "My games", icon: <CalendarIcon size={20} className="text-muted" /> });
  if (role === "referee")
    links.push({ href: "/referee", label: "My assignments", icon: <UsersIcon size={20} className="text-muted" /> });
  return links;
}

/** Initials button that opens "View my profile", role links and "Log out". */
export function AvatarMenu({ initials, role = null }: { initials: string; role?: MemberRole | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
        className="grid h-11 w-11 place-items-center rounded-full bg-avatar text-sm font-extrabold text-avatar-text"
      >
        {initials}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute top-13 left-0 z-50 w-56 overflow-hidden rounded-2xl border border-card-border bg-card shadow-xl"
        >
          <Link
            role="menuitem"
            href="/profile"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 px-4 py-3.5 font-semibold text-text hover:bg-chip"
          >
            <UserIcon size={20} className="text-muted" /> View my profile
          </Link>
          {roleLinks(role).map((l) => (
            <Link
              key={l.href}
              role="menuitem"
              href={l.href}
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 border-t border-card-border px-4 py-3.5 font-semibold text-text hover:bg-chip"
            >
              {l.icon} {l.label}
            </Link>
          ))}
          <form action={signOut}>
            <button
              type="submit"
              role="menuitem"
              className="flex w-full items-center gap-3 border-t border-card-border px-4 py-3.5 text-left font-semibold text-text hover:bg-chip"
            >
              <LogoutIcon size={20} className="text-muted" /> Log out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

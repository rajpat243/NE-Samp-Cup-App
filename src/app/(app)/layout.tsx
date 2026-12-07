import { Suspense } from "react";
import { AppHeader } from "@/components/AppHeader";
import { BapsFooter } from "@/components/BapsFooter";
import { BottomNav } from "@/components/Nav";
import { NavMemory } from "@/components/NavMemory";
import { MissingTeamPopup } from "@/components/live/MissingTeam";
import { getCurrentMember } from "@/lib/member";

/** Same footprint as the bottom nav while it waits for the URL on dynamic routes like /teams/[id]. */
function BottomNavPlaceholder() {
  return (
    <div
      aria-hidden
      className="fixed inset-x-0 bottom-0 z-40 h-[calc(4.75rem+env(safe-area-inset-bottom))] border-t border-nav-border bg-nav lg:hidden"
    />
  );
}

/** Admins get a popup on every page when an official reports a missing team. */
async function AdminAlerts() {
  const member = await getCurrentMember();
  return member?.role === "admin" ? <MissingTeamPopup /> : null;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Suspense fallback={null}>
        <NavMemory />
      </Suspense>
      <Suspense fallback={null}>
        <AdminAlerts />
      </Suspense>
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 sm:px-6">{children}</main>
      {/* Bottom padding keeps the footer clear of the fixed phone nav */}
      <div className="pb-24 lg:pb-6">
        <BapsFooter />
      </div>
      {/* The nav reads the URL (usePathname), which is request time data on dynamic routes */}
      <Suspense fallback={<BottomNavPlaceholder />}>
        <BottomNav />
      </Suspense>
    </div>
  );
}

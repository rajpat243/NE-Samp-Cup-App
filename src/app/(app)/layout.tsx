import { Suspense } from "react";
import { AppHeader } from "@/components/AppHeader";
import { BapsFooter } from "@/components/BapsFooter";
import { BottomNav } from "@/components/Nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 sm:px-6">{children}</main>
      {/* Bottom padding keeps the footer clear of the fixed phone nav */}
      <div className="pb-24 lg:pb-6">
        <BapsFooter />
      </div>
      {/* The nav reads the URL; on dynamic routes (/games/[id]) that is request time data. */}
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </div>
  );
}

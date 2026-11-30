import { Suspense } from "react";
import { getCurrentMember } from "@/lib/member";
import { HomeDashboard } from "./HomeDashboard";

export const metadata = { title: "Home · NE Samp Cup" };

async function HomeForMember() {
  const member = await getCurrentMember();
  return <HomeDashboard member={member} />;
}

function HomeSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="mx-auto h-6 w-56 animate-pulse rounded-full bg-chip" />
      <div className="h-14 animate-pulse rounded-full bg-chip" />
      <div className="h-32 animate-pulse rounded-3xl bg-card" />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeForMember />
    </Suspense>
  );
}

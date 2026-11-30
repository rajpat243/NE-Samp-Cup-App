import { Suspense } from "react";
import { getCurrentMember } from "@/lib/member";
import { getHomeExtras } from "@/lib/data/fan";
import { HomeDashboard } from "./HomeDashboard";
import { AnnouncementPopup } from "@/components/fan/AnnouncementPopup";
import { LiveRefresher } from "@/components/fan/LiveRefresher";

export const metadata = { title: "Home · NE Samp Cup" };

async function HomeForMember() {
  const member = await getCurrentMember();
  const extras = await getHomeExtras(member?.team?.id ?? null);
  return (
    <>
      <LiveRefresher active={extras.myGames.some((g) => g.status === "live" || g.status === "review")} />
      <AnnouncementPopup announcements={extras.announcements} />
      <HomeDashboard member={member} {...extras} />
    </>
  );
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

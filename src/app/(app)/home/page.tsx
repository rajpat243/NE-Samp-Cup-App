import { Suspense } from "react";
import { getCurrentMember } from "@/lib/member";
import { getHomeExtras, getTeamPage } from "@/lib/data/fan";
import { loadRules } from "@/lib/rules";
import { RulesContent } from "@/components/fan/RulesContent";
import { HomeDashboard } from "./HomeDashboard";
import { AnnouncementPopup } from "@/components/fan/AnnouncementPopup";

async function HomeForMember() {
  const member = await getCurrentMember();
  const teamId = member?.team?.id ?? null;
  const [extras, teamPage] = await Promise.all([getHomeExtras(teamId), teamId ? getTeamPage(teamId) : Promise.resolve(null)]);
  return (
    <>
      <AnnouncementPopup announcements={extras.announcements} />
      <HomeDashboard
        member={member}
        {...extras}
        teamStats={teamPage ? { center: teamPage.center, roster: teamPage.roster, totals: teamPage.totals } : null}
        rules={<RulesContent rules={loadRules()} />}
      />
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

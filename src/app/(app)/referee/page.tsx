import Link from "next/link";
import { Suspense } from "react";
import { AssignmentList } from "@/components/live/AssignmentList";
import { RefereeGameWatch } from "@/components/live/RefereeGameWatch";
import { ShotClockTool } from "@/components/live/ShotClockTool";
import { EmptyState, PageTitle, SectionTitle } from "@/components/ui";
import { loadAssignments, loadGameBundle } from "@/lib/live/server";
import { getCurrentMember } from "@/lib/member";
import { BackLink } from "@/components/BackLink";

export const metadata = { title: "Referee · NE Samp Cup" };

async function Watch({ searchParams }: { searchParams: PageProps<"/referee">["searchParams"] }) {
  const { game } = await searchParams;
  if (typeof game !== "string") return null;
  const bundle = await loadGameBundle(game);
  if (!bundle) return null;
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <SectionTitle>Your game</SectionTitle>
        <Link href="/referee" className="text-sm font-semibold text-muted">
          Close
        </Link>
      </div>
      <RefereeGameWatch bundle={bundle} />
    </section>
  );
}

async function Assignments() {
  const member = await getCurrentMember();
  if (!member) return <EmptyState message="Sign in to see your games." />;
  const games = await loadAssignments(member.id, { duties: ["ref"], all: member.role === "admin" });
  return (
    <AssignmentList
      games={games}
      hrefFor={(g) => `/referee?game=${g.id}`}
      emptyMessage="You don't have any referee assignments yet."
    />
  );
}

export default function RefereePage({ searchParams }: PageProps<"/referee">) {
  return (
    <div className="space-y-5">
      <BackLink />
      <PageTitle>Referee</PageTitle>
      <Suspense fallback={null}>
        <Watch searchParams={searchParams} />
      </Suspense>
      <ShotClockTool />
      <Suspense fallback={<div className="h-40 animate-pulse rounded-3xl bg-card" aria-busy="true" />}>
        <Assignments />
      </Suspense>
    </div>
  );
}

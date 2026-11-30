import { Suspense } from "react";
import { AssignmentList } from "@/components/live/AssignmentList";
import { EmptyState, PageTitle } from "@/components/ui";
import { loadAssignments } from "@/lib/live/server";
import { getCurrentMember } from "@/lib/member";
import { BackLink } from "@/components/BackLink";

export const metadata = { title: "Scorekeeper · NE Samp Cup" };

async function Assignments() {
  const member = await getCurrentMember();
  if (!member) return <EmptyState message="Sign in to see your games." />;
  const isAdmin = member.role === "admin";
  const games = await loadAssignments(member.id, { duties: ["stats", "clock"], all: isAdmin });
  return (
    <>
      <p className="text-center text-sm text-muted">
        {isAdmin ? "Admins can keep score for any game." : "Games on your court. Tap one to open the scoring console."}
      </p>
      <AssignmentList
        games={games}
        hrefFor={(g) => `/scorekeeper/${g.id}`}
        emptyMessage="You don't have any scorekeeping assignments yet."
      />
    </>
  );
}

export default function ScorekeeperPage() {
  return (
    <div className="space-y-5">
      <BackLink />
      <PageTitle>Scorekeeper</PageTitle>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-3xl bg-card" aria-busy="true" />}>
        <Assignments />
      </Suspense>
    </div>
  );
}

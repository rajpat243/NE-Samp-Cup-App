import { Suspense } from "react";
import { AppearancePicker } from "./AppearancePicker";
import { ProfileCard, toProfileView } from "@/components/ProfileCard";
import { BackLink } from "@/components/BackLink";
import { SignOutButton } from "@/components/SignOutButton";
import { Card, EmptyState, PageTitle, SectionTitle } from "@/components/ui";
import { getCurrentMember } from "@/lib/member";
import { Greeting } from "@/components/Greeting";

export const metadata = { title: "Profile · NE Samp Cup" };

async function MemberProfile() {
  const member = await getCurrentMember();
  if (!member) return <EmptyState message="Sign in to see your profile." />;
  return (
    <>
      <Greeting text={member.greeting} />
      <ProfileCard p={toProfileView(member)} />
    </>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="mx-auto h-6 w-56 animate-pulse rounded-full bg-chip" />
      <div className="h-72 animate-pulse rounded-3xl bg-card" />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <BackLink />
      <PageTitle>Profile</PageTitle>
      <Suspense fallback={<ProfileSkeleton />}>
        <MemberProfile />
      </Suspense>

      <div>
        <SectionTitle className="mb-4">Appearance</SectionTitle>
        <Card className="p-2">
          <AppearancePicker />
        </Card>
      </div>

      <SignOutButton />
    </div>
  );
}

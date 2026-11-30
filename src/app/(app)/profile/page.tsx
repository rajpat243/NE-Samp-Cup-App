import { Suspense } from "react";
import { AppearancePicker } from "./AppearancePicker";
import { ProfileCard, toProfileView } from "@/components/ProfileCard";
import { LogoutIcon } from "@/components/icons";
import { Card, EmptyState, PageTitle, SectionTitle } from "@/components/ui";
import { getCurrentMember } from "@/lib/member";
import { signOut } from "@/lib/session-actions";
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

      <form action={signOut}>
        <button
          type="submit"
          className="flex w-full items-center justify-center gap-3 rounded-3xl bg-[#0b2265] py-4 text-lg font-semibold text-white"
        >
          <LogoutIcon size={22} /> Logout
        </button>
      </form>
    </div>
  );
}

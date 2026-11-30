import Link from "next/link";
import { AppearancePicker } from "./AppearancePicker";
import { ProfileCard } from "@/components/ProfileCard";
import { LogoutIcon } from "@/components/icons";
import { Card, PageTitle, SectionTitle } from "@/components/ui";

export const metadata = { title: "Profile · NE Samp Cup" };

// Placeholder until auth is wired up
const PLACEHOLDER = {
  firstName: "Member",
  lastName: "",
  bkmsId: "000000",
  center: "Center",
  role: "player",
  team: "Team not assigned",
  stats: { pts: 0, reb: 0, stl: 0, blk: 0 },
};

export default function ProfilePage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageTitle>Profile</PageTitle>
      <p className="text-center text-lg font-semibold text-navy">Jai Swaminarayan</p>
      <ProfileCard p={PLACEHOLDER} />

      <div>
        <SectionTitle className="mb-4">Appearance</SectionTitle>
        <Card className="p-2">
          <AppearancePicker />
        </Card>
      </div>

      <Link
        href="/login"
        className="flex w-full items-center justify-center gap-3 rounded-3xl bg-[#0b2265] py-4 text-lg font-semibold text-white"
      >
        <LogoutIcon size={22} /> Logout
      </Link>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { PillTabs } from "@/components/PillTabs";
import { ProfileCard } from "@/components/ProfileCard";
import { BookIcon, CalendarIcon, FoodIcon, HomeIcon, UserIcon } from "@/components/icons";
import { Avatar, Card, EmptyState, SectionTitle } from "@/components/ui";

type Tab = "team" | "events" | "food" | "profile";

const TABS = [
  { value: "team" as const, label: "My Team", icon: <HomeIcon size={22} /> },
  { value: "events" as const, label: "Event Schedule", icon: <CalendarIcon size={22} /> },
  { value: "food" as const, label: "Food Menu", icon: <FoodIcon size={22} /> },
  { value: "profile" as const, label: "Profile", icon: <UserIcon size={22} /> },
];

// Placeholder member until sign in is wired up
const PLACEHOLDER = {
  firstName: "Member",
  lastName: "",
  bkmsId: "000000",
  center: "Center",
  role: "player",
  team: null,
  stats: { pts: 0, reb: 0, stl: 0, blk: 0 },
};

export function HomeDashboard() {
  const [tab, setTab] = useState<Tab>("team");

  return (
    <div className="space-y-6">
      <p className="text-center text-lg font-semibold text-navy">Jai Swaminarayan</p>

      <PillTabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === "team" && (
        <div className="space-y-6">
          <Card className="flex items-center gap-5 p-6">
            <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-avatar text-2xl font-extrabold text-avatar-text">
              ?
            </span>
            <div className="min-w-0">
              <p className="text-2xl leading-tight font-bold text-text">Team not assigned yet</p>
              <p className="mt-1 text-lg text-muted">Record: 0-0</p>
            </div>
          </Card>

          <Link href="/rules" className="block">
            <Card className="flex items-center gap-4 px-5 py-4">
              <Avatar label={<BookIcon size={20} />} />
              <div className="flex-1">
                <p className="font-bold text-text">Official rules</p>
                <p className="text-sm text-muted">Game logistics, scoring, fouls, overtime, seeding</p>
              </div>
            </Card>
          </Link>

          <div>
            <SectionTitle className="mb-4">Schedule</SectionTitle>
            <Card>
              <EmptyState message="Your games will show up here once the schedule is posted." />
            </Card>
          </div>
        </div>
      )}

      {tab === "events" && <EmptyState message="No event schedule available yet." />}
      {tab === "food" && <EmptyState message="No food menu available yet." />}
      {tab === "profile" && <ProfileCard p={PLACEHOLDER} />}
    </div>
  );
}

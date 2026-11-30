"use client";

import Link from "next/link";
import { useState } from "react";
import { PillTabs } from "@/components/PillTabs";
import { ProfileCard, toProfileView } from "@/components/ProfileCard";
import type { CurrentMember } from "@/lib/member";
import { BookIcon, CalendarIcon, FoodIcon, HomeIcon, UserIcon } from "@/components/icons";
import { Avatar, Card, EmptyState, SectionTitle } from "@/components/ui";
import { Greeting } from "@/components/Greeting";

type Tab = "team" | "events" | "food" | "profile";

const TABS = [
  { value: "team" as const, label: "My Team", icon: <HomeIcon size={22} /> },
  { value: "events" as const, label: "Event Schedule", icon: <CalendarIcon size={22} /> },
  { value: "food" as const, label: "Food Menu", icon: <FoodIcon size={22} /> },
  { value: "profile" as const, label: "Profile", icon: <UserIcon size={22} /> },
];

/** Short team badge, e.g. "Hartford Team 1" -> "HT1". */
function teamBadge(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => (/^\d+$/.test(w) ? w : w.charAt(0)))
      .join("")
      .toUpperCase()
      .slice(0, 4) || "?"
  );
}

export function HomeDashboard({ member }: { member: CurrentMember | null }) {
  const [tab, setTab] = useState<Tab>("team");
  const team = member?.team ?? null;

  return (
    <div className="space-y-6">
      <Greeting text={member?.greeting ?? "Jai Swaminarayan"} />

      <PillTabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === "team" && (
        <div className="space-y-6">
          <Card className="flex items-center gap-5 p-6">
            <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-avatar text-2xl font-extrabold text-avatar-text">
              {team ? teamBadge(team.name) : "?"}
            </span>
            <div className="min-w-0">
              <p className="text-2xl leading-tight font-bold text-text">{team?.name ?? "Team not assigned yet"}</p>
              <p className="mt-1 text-lg text-muted">
                Record: {team?.wins ?? 0}-{team?.losses ?? 0}
              </p>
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
      {tab === "profile" &&
        (member ? <ProfileCard p={toProfileView(member)} /> : <EmptyState message="Sign in to see your profile." />)}
    </div>
  );
}

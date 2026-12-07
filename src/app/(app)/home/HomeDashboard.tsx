"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { PillTabs } from "@/components/PillTabs";
import { ProfileCard, toProfileView } from "@/components/ProfileCard";
import type { CurrentMember } from "@/lib/member";
import { BookIcon, CalendarIcon, ChevronDownIcon, FoodIcon, HomeIcon, PinIcon, ShieldIcon, UserIcon, UsersIcon } from "@/components/icons";
import { SignOutButton } from "@/components/SignOutButton";
import { Avatar, Card, EmptyState, SectionTitle } from "@/components/ui";
import { Greeting } from "@/components/Greeting";
import { ContentText } from "@/components/fan/ContentText";
import { FanGameCard } from "@/components/fan/FanGameCard";
import { teamBadge, type AnnouncementView, type GameView } from "@/lib/data/fan-shape";
import { useLiveScores } from "@/components/fan/useLiveScores";
import { TeamStatsTable, type RosterStatLine, type StatLine } from "@/components/fan/TeamStatsTable";
import { formatSlotTime } from "@/lib/live/derive";
import { describeLunch, suggestLunch, type LunchWindow } from "@/lib/tournament/lunch";

type Tab = "team" | "events" | "food" | "rules" | "profile";

function isTab(v: string | null): v is Tab {
  return v === "team" || v === "events" || v === "food" || v === "rules" || v === "profile";
}

const TABS = [
  { value: "team" as const, label: "My Team", icon: <HomeIcon size={22} /> },
  { value: "rules" as const, label: "Rules", icon: <BookIcon size={22} /> },
  { value: "events" as const, label: "Event Schedule", icon: <CalendarIcon size={22} /> },
  { value: "food" as const, label: "Food Menu", icon: <FoodIcon size={22} /> },
  { value: "profile" as const, label: "Profile", icon: <UserIcon size={22} /> },
];

const ASSIGNMENTS: Partial<Record<CurrentMember["role"], { href: string; label: string; note: string }>> = {
  scorekeeper: { href: "/scorekeeper", label: "My scorekeeping", note: "Your courts, games and fellow officials" },
  referee: { href: "/referee", label: "My assignments", note: "Your courts, games and the shot clock" },
  admin: { href: "/admin", label: "Admin console", note: "Master schedule, teams, standings and announcements" },
};

/** Staff pages, by role (these used to live in the header's initials menu). */
function staffLinks(role: CurrentMember["role"]) {
  const links: { href: string; label: string; note: string; icon: React.ReactNode }[] = [];
  if (role === "admin")
    links.push({ href: "/admin", label: "Admin console", note: "Schedule, teams, standings, announcements", icon: <ShieldIcon size={20} /> });
  if (role === "scorekeeper" || role === "admin")
    links.push({ href: "/scorekeeper", label: "My games", note: "Score and run the clock", icon: <CalendarIcon size={20} /> });
  if (role === "referee")
    links.push({ href: "/referee", label: "My assignments", note: "Your courts and the shot clock", icon: <UsersIcon size={20} /> });
  return links;
}

function LinkCard({ href, icon, title, note }: { href: string; icon: React.ReactNode; title: string; note: string }) {
  return (
    <Link href={href} className="block">
      <Card className="flex items-center gap-4 px-5 py-4">
        <Avatar label={icon} />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-text">{title}</p>
          <p className="text-sm text-muted">{note}</p>
        </div>
        <ChevronDownIcon className="-rotate-90 text-muted" size={20} />
      </Card>
    </Link>
  );
}

type Props = {
  member: CurrentMember | null;
  myGames: GameView[];
  eventSchedule: string;
  foodMenu: string;
  announcements: AnnouncementView[];
  lunchWindow: LunchWindow | null;
  /** Tournament totals for the member's team (every player, regular season and playoffs). */
  teamStats: { center: string; roster: RosterStatLine[]; totals: StatLine } | null;
  /** The official rules, rendered on the server. */
  rules: ReactNode;
};

/** Suggested lunch break for the member's team, from its current game times. */
function LunchCard({ games, window }: { games: GameView[]; window: LunchWindow }) {
  const suggestion = suggestLunch(
    games.map((g) => g.startsAt),
    window,
  );
  if (!suggestion) return null;
  const { headline, detail } = describeLunch(suggestion, formatSlotTime);
  return (
    <Card className="flex items-start gap-4 border-orange bg-orange-soft px-5 py-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-orange text-white">
        <FoodIcon size={22} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-bold tracking-wider text-orange uppercase" data-testid="lunch-suggestion">
          Suggested lunch for your team
        </p>
        <p className="mt-0.5 text-xl leading-tight font-bold text-text">{headline}</p>
        <p className="mt-1 text-sm text-muted">{detail}</p>
      </div>
    </Card>
  );
}

export function HomeDashboard({ member, myGames: initialGames, eventSchedule, foodMenu, announcements, lunchWindow, teamStats, rules }: Props) {
  const myGames = useLiveScores(initialGames);
  // The tab lives in the URL (?tab=food) so the header's SAMP CUP wordmark
  // (/home?tab=team) brings you back to My Team from any tab.
  const params = useSearchParams();
  const urlTab = params.get("tab");
  const tab: Tab = isTab(urlTab) ? urlTab : "team";
  // Next keeps useSearchParams in sync with native history updates.
  const setTab = (t: Tab) => window.history.replaceState(null, "", `/home?tab=${t}`);
  const team = member?.team ?? null;
  const assignment = member ? ASSIGNMENTS[member.role] : undefined;
  const upcoming = myGames.filter((g) => g.status !== "final");
  const results = myGames.filter((g) => g.status === "final").reverse();

  return (
    <div className="space-y-6">
      <Greeting text={member?.greeting ?? "Jai Swaminarayan"} />

      <PillTabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === "team" && (
        <div className="space-y-6">
          {assignment && (
            <LinkCard href={assignment.href} icon={<CalendarIcon size={20} />} title={assignment.label} note={assignment.note} />
          )}

          {(team || !assignment) && (
            <Card className="overflow-hidden">
              {team ? (
                <>
                <Link href={`/teams/${team.id}`} className="flex items-center gap-5 p-6">
                  <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-avatar text-2xl font-extrabold text-avatar-text">
                    {teamBadge(team.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-2xl leading-tight font-bold text-text">{team.name}</p>
                    <p className="mt-1 text-lg text-muted">
                      Record: {team.wins}-{team.losses}
                    </p>
                    {teamStats?.center && <p className="text-muted">Center: {teamStats.center}</p>}
                  </div>
                </Link>
                {teamStats && (
                  <div className="border-t border-card-border" data-testid="my-team-stats">
                    <TeamStatsTable roster={teamStats.roster} totals={teamStats.totals} bare />
                  </div>
                )}
                </>
              ) : (
                <div className="flex items-center gap-5 p-6">
                  <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-avatar text-2xl font-extrabold text-avatar-text">
                    ?
                  </span>
                  <p className="text-2xl leading-tight font-bold text-text">Team not assigned yet</p>
                </div>
              )}
            </Card>
          )}

          {team && (
            <section className="space-y-4">
              <SectionTitle>Upcoming games</SectionTitle>
              {upcoming.length ? (
                upcoming.map((g) => <FanGameCard key={g.id} g={g} />)
              ) : (
                <Card>
                  <EmptyState message="Your games will show up here once the schedule is posted." />
                </Card>
              )}
            </section>
          )}

          {results.length > 0 && (
            <section className="space-y-4">
              <SectionTitle>Finished games</SectionTitle>
              {results.map((g) => (
                <FanGameCard key={g.id} g={g} />
              ))}
            </section>
          )}

          {announcements.length > 0 && (
            <section className="space-y-4">
              <SectionTitle>Announcements</SectionTitle>
              {announcements.map((a) => (
                <Card key={a.id} className="px-5 py-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-bold text-text">{a.title || "Tournament update"}</p>
                    <p className="shrink-0 text-xs text-muted">{a.when}</p>
                  </div>
                  <p className="mt-1 whitespace-pre-line text-muted">{a.body}</p>
                </Card>
              ))}
            </section>
          )}

        </div>
      )}

      {tab === "events" &&
        (eventSchedule.trim() ? (
          <Card className="p-6">
            <ContentText text={eventSchedule} title="The Day" icon={<PinIcon size={26} />} />
          </Card>
        ) : (
          <EmptyState message="No event schedule available yet." />
        ))}

      {tab === "food" && (
        <div className="space-y-4">
          {team && lunchWindow && <LunchCard games={myGames} window={lunchWindow} />}
          {foodMenu.trim() ? (
            <Card className="p-6">
              <ContentText text={foodMenu} title="Food Menu" icon={<FoodIcon size={26} />} />
            </Card>
          ) : (
            <EmptyState message="No food menu available yet." />
          )}
        </div>
      )}

      {tab === "rules" && rules}

      {tab === "profile" &&
        (member ? (
          <div className="space-y-4">
            <ProfileCard p={toProfileView(member)} />
            {staffLinks(member.role).map((l) => (
              <LinkCard key={l.href} href={l.href} icon={l.icon} title={l.label} note={l.note} />
            ))}
            <SignOutButton />
          </div>
        ) : (
          <EmptyState message="Sign in to see your profile." />
        ))}
    </div>
  );
}

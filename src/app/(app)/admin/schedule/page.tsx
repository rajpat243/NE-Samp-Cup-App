import { Suspense } from "react";
import { ScheduleGenerator } from "@/components/admin/ScheduleGenerator";
import { AdminSkeleton, AdminsOnly, Section } from "@/components/admin/shared";
import { getAdminContext, loadCourts, loadGames, loadMembers, loadTeams } from "@/lib/data/admin";

export const metadata = { title: "Schedule · Admin" };

async function Schedule() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const [teams, courts, games, { links }] = await Promise.all([
    loadTeams(ctx.supabase),
    loadCourts(ctx.supabase),
    loadGames(ctx.supabase, "regular"),
    loadMembers(ctx.supabase),
  ]);
  const teamOpts = teams.map((t) => ({ id: t.id, name: t.name, size: links.filter((l) => l.team_id === t.id).length }));
  return (
    <Section title="Schedule generator">
      <p className="text-sm text-muted">
        Every team plays 4 different opponents, picked at random. Games are packed onto the courts in 20 minute slots with
        no team or court double booked. Preview as many times as you like; nothing changes until you publish.
      </p>
      <ScheduleGenerator
        teams={teamOpts}
        courts={courts}
        existing={games.length}
        started={games.filter((g) => g.status !== "scheduled").length}
      />
    </Section>
  );
}

export default function SchedulePage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Schedule />
    </Suspense>
  );
}

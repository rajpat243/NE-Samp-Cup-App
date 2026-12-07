import { Suspense } from "react";
import { TeamsManager } from "@/components/admin/TeamsManager";
import { AdminSkeleton, AdminsOnly, Section } from "@/components/admin/shared";
import { EmptyState } from "@/components/ui";
import { fullName, getAdminContext, loadMembers, loadSizes, loadTeams } from "@/lib/data/admin";

async function Teams() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const [{ members, links }, teams, sizes] = await Promise.all([
    loadMembers(ctx.supabase),
    loadTeams(ctx.supabase),
    loadSizes(ctx.supabase),
  ]);
  const byId = new Map(members.map((m) => [m.id, m]));
  const view = teams.map((t) => ({
    ...t,
    number: t.team_number,
    players: links
      .filter((l) => l.team_id === t.id)
      .map((l) => byId.get(l.profile_id))
      .filter((m) => m !== undefined)
      .map((m) => ({ id: m.id, name: fullName(m), bkmsId: m.bkms_id, size: sizes.get(m.id) ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));
  const onTeam = new Set(links.map((l) => l.profile_id));
  const free = members
    .filter((m) => m.role === "player" && !onTeam.has(m.id))
    .map((m) => ({ id: m.id, name: fullName(m), bkmsId: m.bkms_id, center: m.center }));

  return (
    <Section title="Teams">
      <p className="text-sm text-muted">
        Teams have 3 players plus an optional 4th, and a player can only be on one team. Use Swap to trade between full
        teams. Bulk changes are easier with the teams import.
      </p>
      {teams.length ? (
        <TeamsManager teams={view} free={free} />
      ) : (
        <EmptyState message="No teams yet. Import them with npm run import:teams." />
      )}
    </Section>
  );
}

export default function TeamsPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Teams />
    </Suspense>
  );
}

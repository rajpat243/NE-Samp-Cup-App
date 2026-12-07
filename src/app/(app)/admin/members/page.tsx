import { Suspense } from "react";
import { MembersManager } from "@/components/admin/MembersManager";
import { AdminSkeleton, AdminsOnly, Section } from "@/components/admin/shared";
import { fullName, getAdminContext, loadMembers, loadSizes, loadTeams } from "@/lib/data/admin";

async function Members() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const [{ members, links }, teams, sizes] = await Promise.all([
    loadMembers(ctx.supabase),
    loadTeams(ctx.supabase),
    loadSizes(ctx.supabase),
  ]);
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const view = members.map((m) => {
    const link = links.find((l) => l.profile_id === m.id);
    return {
      id: m.id,
      bkmsId: m.bkms_id,
      name: fullName(m),
      center: m.center,
      role: m.role,
      team: link ? (teamName.get(link.team_id) ?? null) : null,
      size: sizes.get(m.id) ?? null,
    };
  });
  return (
    <Section title="Members">
      <p className="text-sm text-muted">
        Roles decide which screens a member sees. Only admins can change them, and every change is logged.
      </p>
      <MembersManager members={view} meId={ctx.userId} />
    </Section>
  );
}

export default function MembersPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Members />
    </Suspense>
  );
}

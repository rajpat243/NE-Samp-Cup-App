import { Suspense } from "react";
import { AnnouncementComposer } from "@/components/admin/AnnouncementComposer";
import { AdminSkeleton, AdminsOnly, Section } from "@/components/admin/shared";
import { fullName, getAdminContext, loadAnnouncements, loadMembers } from "@/lib/data/admin";

export const metadata = { title: "Announcements · Admin" };

async function Announcements() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const [sent, { members }] = await Promise.all([loadAnnouncements(ctx.supabase), loadMembers(ctx.supabase)]);
  const centers = [...new Set(members.map((m) => m.center).filter(Boolean))].sort();
  const who = new Map(members.map((m) => [m.id, fullName(m)]));
  return (
    <Section title="Announcements">
      <AnnouncementComposer
        centers={centers}
        sent={sent.map((a) => ({
          id: a.id,
          title: a.title,
          body: a.body,
          roles: a.target_roles,
          centers: a.target_centers,
          at: a.created_at,
          by: (a.created_by && who.get(a.created_by)) || "Admin",
        }))}
      />
    </Section>
  );
}

export default function AnnouncementsPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Announcements />
    </Suspense>
  );
}

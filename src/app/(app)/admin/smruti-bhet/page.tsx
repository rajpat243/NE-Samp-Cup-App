import { Suspense } from "react";
import { AdminSkeleton, AdminsOnly, Section } from "@/components/admin/shared";
import { SmrutiBhetList, type BhetPerson } from "@/components/admin/SmrutiBhetList";
import { getAdminContext } from "@/lib/data/admin";

type Row = {
  id: string;
  profile_id: string | null;
  name: string;
  center: string;
  shirt_size: string | null;
  received_at: string | null;
  profile: { bkms_id: string; first_name: string; last_name: string; center: string; role: string } | null;
};

async function Bhet() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const { data, error } = await ctx.supabase
    .from("smruti_bhet")
    .select(
      "id, profile_id, name, center, shirt_size, received_at, profile:profiles!smruti_bhet_profile_id_fkey(bkms_id, first_name, last_name, center, role)",
    )
    .returns<Row[]>();
  if (error) throw new Error(`Could not load the smruti bhet list: ${error.message}`);
  const people: BhetPerson[] = (data ?? [])
    .map((r) => ({
      id: r.id,
      name: r.profile ? `${r.profile.first_name} ${r.profile.last_name}`.trim() : r.name,
      center: r.profile ? r.profile.center : r.center,
      bkmsId: r.profile?.bkms_id ?? null,
      role: r.profile?.role ?? "volunteer",
      shirtSize: r.shirt_size,
      receivedAt: r.received_at,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Section title="Smruti bhet">
      <p className="text-sm text-muted">
        Check people off as they collect their smruti bhet. If it&apos;s a shirt, confirm the size before handing it over.
        Everyone in the app is listed; add volunteers who aren&apos;t.
      </p>
      <SmrutiBhetList initial={people} />
    </Section>
  );
}

export default function SmrutiBhetPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Bhet />
    </Suspense>
  );
}

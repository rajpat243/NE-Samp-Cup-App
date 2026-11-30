import { Suspense } from "react";
import { ContentEditor } from "@/components/admin/ContentEditor";
import { AdminSkeleton, AdminsOnly, Section } from "@/components/admin/shared";
import { getAdminContext, loadContent } from "@/lib/data/admin";

export const metadata = { title: "Content · Admin" };

async function Content() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const content = await loadContent(ctx.supabase);
  return (
    <Section title="Home page tabs">
      <div className="grid gap-4 lg:grid-cols-2">
        <ContentEditor
          k="event_schedule"
          title="Event Schedule"
          hint="Non game agenda shown on the Home tab. One item per line, e.g. 8:00 AM · Check in"
          initial={content.event_schedule?.body ?? ""}
          updatedAt={content.event_schedule?.updated_at ?? null}
        />
        <ContentEditor
          k="food_menu"
          title="Food Menu"
          hint="Meals and times shown on the Home tab. One item per line, e.g. 12:30 PM · Lunch: pav bhaji"
          initial={content.food_menu?.body ?? ""}
          updatedAt={content.food_menu?.updated_at ?? null}
        />
      </div>
    </Section>
  );
}

export default function ContentPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Content />
    </Suspense>
  );
}

import { Suspense } from "react";
import { ContentEditor } from "@/components/admin/ContentEditor";
import { LunchWindowForm } from "@/components/admin/LunchWindowForm";
import { AdminSkeleton, AdminsOnly, Section } from "@/components/admin/shared";
import { getAdminContext, loadContent, loadGames, loadSettings } from "@/lib/data/admin";
import { toEasternInput } from "../_lib/time";

async function Content() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const [content, settings, games] = await Promise.all([loadContent(ctx.supabase), loadSettings(ctx.supabase), loadGames(ctx.supabase)]);
  // Tournament date for the lunch window: the day most games are on (Eastern), else the saved window's day.
  const perDay = new Map<string, number>();
  for (const g of games) {
    if (!g.slot_start) continue;
    const d = toEasternInput(g.slot_start).slice(0, 10);
    perDay.set(d, (perDay.get(d) ?? 0) + 1);
  }
  const busiest = [...perDay].sort((x, y) => y[1] - x[1])[0]?.[0];
  const day = busiest ?? (settings.lunchStart ? toEasternInput(settings.lunchStart).slice(0, 10) : "2027-01-18");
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
        <div className="space-y-4">
          <ContentEditor
            k="food_menu"
            title="Food Menu"
            hint="Meals and times shown on the Home tab. One item per line, e.g. 12:30 PM · Lunch: pav bhaji"
            initial={content.food_menu?.body ?? ""}
            updatedAt={content.food_menu?.updated_at ?? null}
          />
          <LunchWindowForm
            day={day}
            start={toEasternInput(settings.lunchStart).slice(11)}
            end={toEasternInput(settings.lunchEnd).slice(11)}
            startIso={settings.lunchStart}
            endIso={settings.lunchEnd}
          />
        </div>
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

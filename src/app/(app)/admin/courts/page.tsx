import { Suspense } from "react";
import { CourtsManager, type CourtView, type Official } from "@/components/admin/CourtsManager";
import { AdminSkeleton, AdminsOnly, Section } from "@/components/admin/shared";
import { fullName, getAdminContext, loadCourtOfficials, loadCourts, loadGames, loadMembers } from "@/lib/data/admin";
import { crewGaps } from "../_lib/crew";

export const metadata = { title: "Courts · Admin" };

async function Courts() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  const [courts, crew, { members }, games] = await Promise.all([
    loadCourts(ctx.supabase),
    loadCourtOfficials(ctx.supabase),
    loadMembers(ctx.supabase),
    loadGames(ctx.supabase),
  ]);
  const courtOf = new Map(crew.map((c) => [c.profile_id, c.court_id]));
  const officials: Official[] = members
    .filter((m) => m.role !== "player" || courtOf.has(m.id))
    .map((m) => ({ id: m.id, name: fullName(m), role: m.role, courtId: courtOf.get(m.id) ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const view: CourtView[] = courts.map((c) => {
    const on = crew.filter((x) => x.court_id === c.id);
    const refs = on.filter((x) => x.duty === "ref").map((x) => x.profile_id);
    return {
      id: c.id,
      name: c.name,
      games: games.filter((g) => g.court_id === c.id).length,
      crew: {
        ref1: refs[0] ?? null,
        ref2: refs[1] ?? null,
        stats: on.find((x) => x.duty === "stats")?.profile_id ?? null,
        clock: on.find((x) => x.duty === "clock")?.profile_id ?? null,
      },
    };
  });

  // Rule: every court needs at least 1 referee and 1 scorekeeper before games go on it.
  const warnings: string[] = crewGaps(courts, crew, courts.map((c) => c.id));
  for (const x of crew) {
    const m = members.find((p) => p.id === x.profile_id);
    if (!m) continue;
    const ok = x.duty === "ref" ? ["referee", "admin"].includes(m.role) : ["scorekeeper", "admin"].includes(m.role);
    if (!ok) {
      warnings.push(
        `${fullName(m)} is on ${courts.find((c) => c.id === x.court_id)?.name} as ${x.duty === "ref" ? "a referee" : `the ${x.duty} keeper`} but their role is ${m.role}.`,
      );
    }
  }

  return (
    <Section title="Courts and crews">
      <p className="text-sm text-muted">
        Each court keeps the same crew all day: up to 2 referees, a stats keeper and a clock keeper. Every court needs at
        least 1 referee and 1 scorekeeper before a schedule can be published; a lone scorekeeper runs both stats and the
        clock. Someone can only be on one court. Officials can also be loaded from Excel with
        <code className="mx-1">npm run assign:courts</code>.
      </p>
      <CourtsManager courts={view} officials={officials} warnings={warnings} />
    </Section>
  );
}

export default function CourtsPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Courts />
    </Suspense>
  );
}

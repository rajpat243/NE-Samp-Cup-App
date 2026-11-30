import Link from "next/link";
import { Card, EmptyState, SectionTitle, StatusBadge, cn } from "@/components/ui";
import { cardStatus, formatSlotDay, formatSlotTime, groupAssignments, periodLabel } from "@/lib/live/derive";
import type { AssignmentGame } from "@/lib/live/server";
import type { Duty } from "@/lib/live/types";

const DUTY_LABEL: Record<Duty, string> = { ref: "Referee", stats: "Stats", clock: "Clock" };

function AssignmentCard({ g, href }: { g: AssignmentGame; href: string }) {
  const crew = (["clock", "stats", "ref"] as Duty[])
    .map((d) => ({ d, names: g.officials.filter((o) => o.duty === d).map((o) => o.name) }))
    .filter((x) => x.names.length);
  return (
    <Link href={href} className="block">
      <Card className="px-5 py-4 transition hover:border-orange/50">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {formatSlotDay(g.slot_start)} • {formatSlotTime(g.slot_start)} <span className="mx-1">•</span> {g.court ?? "No court"}
          </p>
          <StatusBadge status={cardStatus(g.status)} />
        </div>
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <p className="font-bold leading-tight text-navy">{g.homeName ?? "TBD"}</p>
          <p className="text-2xl font-extrabold text-orange tabular-nums">
            {g.status === "scheduled" ? "vs" : `${g.home_score} - ${g.away_score}`}
          </p>
          <p className="text-right font-bold leading-tight text-navy">{g.awayName ?? "TBD"}</p>
        </div>
        {g.status !== "scheduled" && g.status !== "final" && (
          <p className="mt-1 text-center text-xs font-semibold text-muted uppercase">{periodLabel(g.status, g.period)}</p>
        )}
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-card-border pt-3 text-xs">
          {g.myDuties.map((d) => (
            <span key={d} className="rounded-full bg-orange-soft px-2.5 py-1 font-bold text-orange">
              You: {DUTY_LABEL[d]}
            </span>
          ))}
          {crew.map(({ d, names }) => (
            <span key={d} className="rounded-full bg-chip px-2.5 py-1 font-semibold text-chip-text">
              {DUTY_LABEL[d]}: {names.join(", ")}
            </span>
          ))}
        </div>
      </Card>
    </Link>
  );
}

export function AssignmentList({
  games,
  hrefFor,
  emptyMessage,
}: {
  games: AssignmentGame[];
  hrefFor: (g: AssignmentGame) => string;
  emptyMessage: string;
}) {
  if (!games.length) return <EmptyState message={emptyMessage} />;
  const groups = groupAssignments(games);
  const sections: [string, AssignmentGame[]][] = [
    ["In progress", groups.current],
    ["Upcoming", groups.upcoming],
    ["Previous", groups.past],
  ];
  return (
    <div className="space-y-6">
      {sections
        .filter(([, list]) => list.length)
        .map(([title, list]) => (
          <section key={title} className={cn("space-y-3")}>
            <SectionTitle>{title}</SectionTitle>
            {list.map((g) => (
              <AssignmentCard key={g.id} g={g} href={hrefFor(g)} />
            ))}
          </section>
        ))}
    </div>
  );
}

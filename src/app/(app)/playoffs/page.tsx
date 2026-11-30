import { Bracket } from "@/components/Bracket";
import { PageTitle } from "@/components/ui";
import { DEMO_BRACKET } from "@/lib/demo";

export const metadata = { title: "Playoffs · NE Samp Cup" };

export default function PlayoffsPage() {
  // No bracket data yet: show a preview so the layout can be reviewed.
  const final = DEMO_BRACKET[DEMO_BRACKET.length - 1].matches[0];
  const champion = final.winner ? final[final.winner] : null;
  return (
    <div className="space-y-6">
      <PageTitle>Playoff Bracket</PageTitle>
      <p className="text-center text-sm text-muted">
        Preview only. The real bracket appears here after the reveal.
      </p>
      <Bracket rounds={DEMO_BRACKET} champion={champion} />
    </div>
  );
}

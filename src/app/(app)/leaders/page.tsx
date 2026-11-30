import { Leaderboard } from "./Leaderboard";
import { PageTitle } from "@/components/ui";

export const metadata = { title: "Leaders · NE Samp Cup" };

export default function LeadersPage() {
  return (
    <div className="space-y-5">
      <PageTitle>Leaderboard</PageTitle>
      <Leaderboard />
    </div>
  );
}

import { PageTitle } from "@/components/ui";
import { loadRules } from "@/lib/rules";
import { BackLink } from "@/components/BackLink";
import { RulesContent } from "@/components/fan/RulesContent";

export default function RulesPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <BackLink />
      <PageTitle>Rules</PageTitle>
      <RulesContent rules={loadRules()} />
    </div>
  );
}

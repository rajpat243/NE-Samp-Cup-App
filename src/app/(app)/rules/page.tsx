import { Card, PageTitle } from "@/components/ui";
import { loadRules } from "@/lib/rules";
import { BackLink } from "@/components/BackLink";

export const metadata = { title: "Rules · NE Samp Cup" };

const pretty = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export default function RulesPage() {
  const rules = loadRules();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <BackLink />
      <PageTitle>Rules</PageTitle>
      <p className="text-center text-muted">NE Samp Cup 2027 · {pretty(rules.title)}</p>
      {rules.sections.map((s) => (
        <Card key={s.title} className="px-5 py-5 sm:px-6">
          <h2 className="wordmark mb-3 text-xl text-navy uppercase">{s.title}</h2>
          <ul className="space-y-2.5">
            {s.items.map((item) => (
              <li key={item} className="flex gap-3 leading-relaxed text-text">
                <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {rules.closing.length > 0 && (
        <div className="py-4 text-center">
          {rules.closing.map((line) => (
            <p
              key={line}
              className={/^[A-Z\s]+$/.test(line) ? "wordmark my-2 text-3xl text-orange" : "text-muted"}
            >
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

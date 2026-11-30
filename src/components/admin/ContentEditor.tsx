"use client";

import { useState, useTransition } from "react";
import { saveContent, type ActionResult } from "@/app/(app)/admin/actions";
import { fmtDayTime } from "@/app/(app)/admin/_lib/time";
import { Card } from "@/components/ui";
import type { ContentKey } from "@/lib/data/admin";
import { buttonCls, inputCls, Notice } from "./kit";

export function ContentEditor({
  k,
  title,
  hint,
  initial,
  updatedAt,
}: {
  k: ContentKey;
  title: string;
  hint: string;
  initial: string;
  updatedAt: string | null;
}) {
  const [body, setBody] = useState(initial);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-lg font-bold text-text">{title}</p>
        <p className="text-xs text-muted">{updatedAt ? `Last saved ${fmtDayTime(updatedAt)}` : "Not set yet"}</p>
      </div>
      <p className="text-sm text-muted">{hint}</p>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10} className={`${inputCls} font-mono text-sm`} />
      <button
        type="button"
        disabled={pending || body === initial}
        className={buttonCls("primary")}
        onClick={() => start(async () => setResult(await saveContent(k, body)))}
      >
        {pending ? "Saving…" : "Save"}
      </button>
      <Notice result={result} />
    </Card>
  );
}

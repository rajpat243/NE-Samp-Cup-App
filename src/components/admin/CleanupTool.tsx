"use client";

import { useState, useTransition } from "react";
import { deleteAccounts, previewCleanup, type ActionResult, type CleanupPreview } from "@/app/(app)/admin/actions";
import { Card } from "@/components/ui";
import { buttonCls, Field, inputCls, Notice } from "./kit";
import { ROLE_LABEL } from "./shared";

export function CleanupTool() {
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<CleanupPreview | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();

  return (
    <Card className="space-y-4 p-4">
      <Field label="BKMS IDs to delete" hint="Separate with spaces, commas or new lines.">
        <textarea
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            setPreview(null);
          }}
          rows={3}
          placeholder="990001, 990002, 990003"
          className={inputCls}
        />
      </Field>
      <button
        type="button"
        disabled={pending || !raw.trim()}
        className={buttonCls("secondary")}
        onClick={() => start(async () => setPreview(await previewCleanup(raw)))}
      >
        Look up
      </button>
      {preview && !preview.ok && <Notice result={{ ok: false, message: preview.message }} />}
      {preview?.ok && (
        <div className="space-y-3">
          {preview.found.length > 0 && (
            <ul className="divide-y divide-card-border rounded-2xl border border-card-border">
              {preview.found.map((f) => (
                <li key={f.bkms_id} className="flex justify-between px-3 py-2 text-sm">
                  <span className="font-semibold text-text">
                    {f.name} <span className="text-muted">· {f.bkms_id}</span>
                  </span>
                  <span className="text-muted">{ROLE_LABEL[f.role] ?? f.role}</span>
                </li>
              ))}
            </ul>
          )}
          {preview.missing.length > 0 && <p className="text-sm text-muted">Not found: {preview.missing.join(", ")}</p>}
          {preview.found.length > 0 && (
            <button
              type="button"
              disabled={pending}
              className={buttonCls("danger")}
              onClick={() => {
                if (!window.confirm(`Permanently delete ${preview.found.length} account(s)? They won't be able to sign in.`)) return;
                start(async () => {
                  const r = await deleteAccounts(preview.found.map((f) => f.bkms_id).join(","));
                  setResult(r);
                  if (r.ok) {
                    setPreview(null);
                    setRaw("");
                  }
                });
              }}
            >
              {pending ? "Deleting…" : `Delete ${preview.found.length} account${preview.found.length === 1 ? "" : "s"}`}
            </button>
          )}
        </div>
      )}
      <Notice result={result} />
    </Card>
  );
}

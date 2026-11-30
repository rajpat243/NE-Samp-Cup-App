"use client";

import { useState, useTransition } from "react";
import { deleteAnnouncement, sendAnnouncement, type ActionResult } from "@/app/(app)/admin/actions";
import { Card, Chip, cn } from "@/components/ui";
import type { MemberRole } from "@/lib/auth";
import { ActionButton, buttonCls, Field, inputCls, Notice } from "./kit";
import { ROLE_LABEL } from "./shared";
import { fmtDayTime } from "@/app/(app)/admin/_lib/time";

export type AnnouncementView = {
  id: string;
  title: string;
  body: string;
  roles: MemberRole[];
  centers: string[];
  at: string;
  by: string;
};

const ROLES: MemberRole[] = ["player", "scorekeeper", "referee", "admin"];

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-sm font-semibold",
        on ? "border-orange bg-orange-soft text-orange" : "border-card-border bg-card text-text",
      )}
    >
      {children}
    </button>
  );
}

export function AnnouncementComposer({ centers, sent }: { centers: string[]; sent: AnnouncementView[] }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [roles, setRoles] = useState<MemberRole[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const audience =
    (roles.length ? roles.map((r) => `${ROLE_LABEL[r]}s`).join(", ") : "Everyone") +
    (picked.length ? ` from ${picked.join(", ")}` : "");

  return (
    <div className="space-y-5">
      <Card className="space-y-4 p-4">
        <Field label="Title (optional)">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Schedule change" className={inputCls} />
        </Field>
        <Field label="Message">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
            placeholder="Court 3 games are moving to Court 5 after lunch."
            className={inputCls}
          />
        </Field>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-text">Who sees it</p>
          <div className="flex flex-wrap gap-2">
            <Toggle on={roles.length === 0} onClick={() => setRoles([])}>
              All roles
            </Toggle>
            {ROLES.map((r) => (
              <Toggle key={r} on={roles.includes(r)} onClick={() => setRoles(flip(roles, r))}>
                {ROLE_LABEL[r]}s
              </Toggle>
            ))}
          </div>
          {centers.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <Toggle on={picked.length === 0} onClick={() => setPicked([])}>
                All centers
              </Toggle>
              {centers.map((c) => (
                <Toggle key={c} on={picked.includes(c)} onClick={() => setPicked(flip(picked, c))}>
                  {c}
                </Toggle>
              ))}
            </div>
          )}
          <p className="text-xs text-muted">Goes to: {audience}. It pops up on their home page.</p>
        </div>
        <button
          type="button"
          disabled={pending || !body.trim()}
          className={buttonCls("primary")}
          onClick={() => {
            if (!window.confirm(`Send to ${audience}?`)) return;
            start(async () => {
              const r = await sendAnnouncement(title, body, roles, picked);
              setResult(r);
              if (r.ok) {
                setTitle("");
                setBody("");
              }
            });
          }}
        >
          {pending ? "Sending…" : "Send announcement"}
        </button>
        <Notice result={result} />
      </Card>

      <div className="space-y-3">
        <p className="font-bold text-text">Sent ({sent.length})</p>
        {sent.length === 0 && <p className="text-sm text-muted">Nothing sent yet.</p>}
        {sent.map((a) => (
          <Card key={a.id} className="space-y-2 p-4">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                {a.title && <p className="font-bold text-text">{a.title}</p>}
                <p className="whitespace-pre-wrap text-text">{a.body}</p>
              </div>
              <ActionButton
                size="sm"
                variant="quiet"
                confirm="Delete this announcement for everyone?"
                action={() => deleteAnnouncement(a.id)}
              >
                Delete
              </ActionButton>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(a.roles.length ? a.roles.map((r) => `${ROLE_LABEL[r]}s`) : ["Everyone"]).map((r) => (
                <Chip key={r} className="px-2 py-0.5 text-xs">
                  {r}
                </Chip>
              ))}
              {a.centers.map((c) => (
                <Chip key={c} className="px-2 py-0.5 text-xs">
                  {c}
                </Chip>
              ))}
              <span className="ml-auto text-muted">
                {a.by} · {fmtDayTime(a.at)}
              </span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import {
  addCourt,
  createDefaultCourts,
  deleteCourt,
  renameCourt,
  setCourtCrew,
  type ActionResult,
  type CourtCrew,
} from "@/app/(app)/admin/actions";
import { Card, cn } from "@/components/ui";
import type { MemberRole } from "@/lib/auth";
import { ActionButton, buttonCls, Field, inputCls, Notice } from "./kit";
import { ROLE_LABEL } from "./shared";

export type Official = { id: string; name: string; role: MemberRole; courtId: number | null };
export type CourtView = { id: number; name: string; crew: CourtCrew; games: number };

const SLOTS: { key: keyof CourtCrew; label: string; prefer: MemberRole[] }[] = [
  { key: "ref1", label: "Referee 1", prefer: ["referee", "admin"] },
  { key: "ref2", label: "Referee 2", prefer: ["referee", "admin"] },
  { key: "stats", label: "Scorekeeper 1", prefer: ["scorekeeper", "admin"] },
  { key: "clock", label: "Scorekeeper 2", prefer: ["scorekeeper", "admin"] },
];

function CrewEditor({ court, officials, courtName }: { court: CourtView; officials: Official[]; courtName: (id: number) => string }) {
  const [crew, setCrew] = useState<CourtCrew>(court.crew);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const dirty = SLOTS.some((s) => crew[s.key] !== court.crew[s.key]);
  const needsMove = result && !result.ok && result.message.includes("Move them here");

  const save = (move: boolean) => start(async () => setResult(await setCourtCrew(court.id, crew, move)));

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {SLOTS.map((s) => {
          const preferred = officials.filter((o) => s.prefer.includes(o.role));
          const rest = officials.filter((o) => !s.prefer.includes(o.role));
          const label = (o: Official) =>
            `${o.name}${o.courtId && o.courtId !== court.id ? ` · on ${courtName(o.courtId)}` : ""}`;
          const picked = officials.find((o) => o.id === crew[s.key]);
          const wrongRole = picked && !s.prefer.includes(picked.role);
          return (
            <Field
              key={s.key}
              label={s.label}
              hint={wrongRole ? `${picked.name} is a ${ROLE_LABEL[picked.role]}. Change their role so they get the right screens.` : undefined}
            >
              <select
                value={crew[s.key] ?? ""}
                onChange={(e) => setCrew({ ...crew, [s.key]: e.target.value || null })}
                className={cn(inputCls, "text-sm", wrongRole && "border-orange")}
              >
                <option value="">Nobody</option>
                <optgroup label={s.prefer.map((r) => ROLE_LABEL[r]).join(" / ")}>
                  {preferred.map((o) => (
                    <option key={o.id} value={o.id}>
                      {label(o)}
                    </option>
                  ))}
                </optgroup>
                {rest.length > 0 && (
                  <optgroup label="Others">
                    {rest.map((o) => (
                      <option key={o.id} value={o.id}>
                        {label(o)} ({ROLE_LABEL[o.role]})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </Field>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!dirty || pending} onClick={() => save(false)} className={buttonCls("primary", "sm")}>
          {pending ? "Saving…" : "Save crew"}
        </button>
        {needsMove && (
          <button type="button" disabled={pending} onClick={() => save(true)} className={buttonCls("secondary", "sm")}>
            Move them here
          </button>
        )}
      </div>
      <Notice result={result} />
    </div>
  );
}

function CourtCard({ court, officials, courtName }: { court: CourtView; officials: Official[]; courtName: (id: number) => string }) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(court.name);
  const missing = Object.values(court.crew).filter((v) => !v).length;
  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        {renaming ? (
          <>
            <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Court name" className={cn(inputCls, "w-44 py-2")} />
            <ActionButton size="sm" action={() => renameCourt(court.id, name)} onDone={(r) => r.ok && setRenaming(false)}>
              Save
            </ActionButton>
          </>
        ) : (
          <p className="text-lg font-bold text-navy">{court.name}</p>
        )}
        <span className={cn("text-xs font-semibold", missing ? "text-orange" : "text-live")}>
          {missing ? `${missing} spot${missing === 1 ? "" : "s"} open` : "Full crew"}
        </span>
        <span className="ml-auto flex gap-1">
          {!renaming && (
            <button type="button" className={buttonCls("quiet", "sm")} onClick={() => setRenaming(true)}>
              Rename
            </button>
          )}
          <ActionButton
            size="sm"
            variant="quiet"
            confirm={`Delete ${court.name}? Its crew assignments are removed too.`}
            action={() => deleteCourt(court.id)}
          >
            Delete
          </ActionButton>
        </span>
      </div>
      <CrewEditor court={court} officials={officials} courtName={courtName} />
      <p className="text-xs text-muted">{court.games} game{court.games === 1 ? "" : "s"} on this court.</p>
    </Card>
  );
}

export function CourtsManager({ courts, officials, warnings }: { courts: CourtView[]; officials: Official[]; warnings: string[] }) {
  const [newName, setNewName] = useState("");
  const courtName = (id: number) => courts.find((c) => c.id === id)?.name ?? "another court";
  return (
    <div className="space-y-4">
      {courts.length === 0 ? (
        <Card className="space-y-3 p-5">
          <p className="text-text">No courts yet. The tournament uses 6.</p>
          <ActionButton action={() => createDefaultCourts(6)}>Create Court 1 to Court 6</ActionButton>
        </Card>
      ) : (
        <>
          {warnings.length > 0 && (
            <Card className="space-y-1 border-orange/50 bg-orange-soft p-4">
              <p className="font-bold text-orange">Check before game day</p>
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-text">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </Card>
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            {courts.map((c) => (
              <CourtCard key={c.id} court={c} officials={officials} courtName={courtName} />
            ))}
          </div>
        </>
      )}
      <Card className="flex flex-col gap-2 p-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label="Add a court">
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={`Court ${courts.length + 1}`} className={inputCls} />
          </Field>
        </div>
        <ActionButton action={() => addCourt(newName || `Court ${courts.length + 1}`)} onDone={(r) => r.ok && setNewName("")}>
          Add court
        </ActionButton>
      </Card>
    </div>
  );
}

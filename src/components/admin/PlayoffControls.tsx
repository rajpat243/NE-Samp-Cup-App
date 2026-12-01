"use client";

import { useState } from "react";
import {
  advancePlayoffs,
  generatePlayoffs,
  resetPlayoffs,
  scheduleRound,
  setBracketRevealed,
} from "@/app/(app)/admin/actions";
import { Card, cn } from "@/components/ui";
import { ActionButton, Field, inputCls } from "./kit";

export function PlayoffControls({
  hasBracket,
  revealed,
  unfinishedRegular,
  rounds,
}: {
  hasBracket: boolean;
  revealed: boolean;
  unfinishedRegular: number;
  rounds: { round: number; name: string }[];
}) {
  const [force, setForce] = useState(false);
  const [includeResults, setIncludeResults] = useState(false);
  const [round, setRound] = useState(rounds[0]?.round ?? 1);
  const [when, setWhen] = useState("2027-01-18T16:00");

  if (!hasBracket) {
    return (
      <Card className="space-y-3 p-4">
        <p className="text-text">
          Creates the top 16 bracket from the current standings (1 v 16, 8 v 9…). Byes go to the top seeds if fewer than 16
          teams. It stays hidden from everyone but admins until you reveal it.
        </p>
        {unfinishedRegular > 0 && (
          <label className="flex items-start gap-2 text-sm text-text">
            <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} className="mt-1 accent-orange" />
            <span>
              {unfinishedRegular} regular season game{unfinishedRegular === 1 ? " is" : "s are"} not final. Generate anyway
              (for testing).
            </span>
          </label>
        )}
        <ActionButton
          action={() => generatePlayoffs(force)}
          confirm="Create the playoff bracket from the current standings?"
        >
          Generate bracket
        </ActionButton>
      </Card>
    );
  }

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card className="space-y-3 p-4">
        <p className="font-bold text-text">Reveal</p>
        <p className="text-sm text-muted">
          {revealed ? "Everyone can see the bracket now." : "Hidden: only admins and each game's crew can see playoff games."}
        </p>
        <ActionButton
          variant={revealed ? "secondary" : "primary"}
          action={() => setBracketRevealed(!revealed)}
          confirm={revealed ? "Hide the bracket from players again?" : "Reveal the bracket to everyone now?"}
        >
          {revealed ? "Hide bracket" : "Reveal bracket"}
        </ActionButton>
      </Card>

      <Card className="space-y-3 p-4">
        <p className="font-bold text-text">Advance winners</p>
        <p className="text-sm text-muted">
          Fills the next round from finished games. Run it after each round (it&apos;s safe to run any time).
        </p>
        <ActionButton action={advancePlayoffs}>Advance bracket</ActionButton>
      </Card>

      <Card className="space-y-3 p-4">
        <p className="font-bold text-text">Put a round on the courts</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Round">
            <select value={round} onChange={(e) => setRound(Number(e.target.value))} className={inputCls}>
              {rounds.map((r) => (
                <option key={r.round} value={r.round}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Start (Eastern)">
            <input type="datetime-local" value={when} step={300} onChange={(e) => setWhen(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <p className="text-xs text-muted">Games go on the courts that have a crew (Court 1, 2, 3…) in bracket order, 20 minutes per slot. Started games aren&apos;t moved.</p>
        <ActionButton action={() => scheduleRound(round, when)}>Schedule round</ActionButton>
      </Card>

      <Card className={cn("space-y-3 p-4", "border-red-500/30")}>
        <p className="font-bold text-text">Reset bracket</p>
        <p className="text-sm text-muted">Deletes every playoff game and hides the bracket.</p>
        <label className="flex items-start gap-2 text-sm text-text">
          <input
            type="checkbox"
            checked={includeResults}
            onChange={(e) => setIncludeResults(e.target.checked)}
            className="mt-1 accent-orange"
          />
          Also delete results of playoff games already played
        </label>
        <ActionButton
          variant="danger"
          action={() => resetPlayoffs(includeResults)}
          confirm="Delete the whole playoff bracket? This can't be undone."
        >
          Reset bracket
        </ActionButton>
      </Card>
    </div>
  );
}

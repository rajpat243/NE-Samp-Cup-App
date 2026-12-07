"use client";

import { useMemo, useState, useTransition } from "react";
import { setMemberRole, type ActionResult } from "@/app/(app)/admin/actions";
import { Card, cn } from "@/components/ui";
import type { MemberRole } from "@/lib/auth";
import { buttonCls, inputCls, Notice } from "./kit";
import { ROLE_LABEL } from "./shared";

export type MemberView = {
  id: string;
  bkmsId: string;
  name: string;
  center: string;
  role: MemberRole;
  team: string | null;
  /** Smruti bhet clothing size. */
  size: string | null;
};

const ROLES: MemberRole[] = ["player", "scorekeeper", "referee", "admin"];

function RoleEditor({ m, isMe }: { m: MemberView; isMe: boolean }) {
  const [role, setRole] = useState<MemberRole>(m.role);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const save = (next: MemberRole) => {
    const msg =
      next === "admin"
        ? `Promote ${m.name} to admin? Admins can change scores, schedules and everyone's roles.`
        : isMe
          ? `Remove your own admin access? You'll lose the admin pages straight away.`
          : `Change ${m.name} from ${ROLE_LABEL[m.role]} to ${ROLE_LABEL[next]}?`;
    if (!window.confirm(msg)) {
      setRole(m.role);
      return;
    }
    start(async () => setResult(await setMemberRole(m.id, next)));
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`Role for ${m.name}`}
          value={role}
          disabled={pending}
          onChange={(e) => setRole(e.target.value as MemberRole)}
          className={cn(inputCls, "w-auto py-2 text-sm")}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
        {role !== m.role && (
          <button type="button" disabled={pending} onClick={() => save(role)} className={buttonCls("primary", "sm")}>
            {pending ? "Saving…" : "Save"}
          </button>
        )}
        {m.role !== "admin" && role === m.role && (
          <button type="button" disabled={pending} onClick={() => save("admin")} className={buttonCls("quiet", "sm")}>
            Promote to admin
          </button>
        )}
      </div>
      <Notice result={result} />
    </div>
  );
}

export function MembersManager({ members, meId }: { members: MemberView[]; meId: string }) {
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<MemberRole | "all">("all");
  const counts = useMemo(
    () => Object.fromEntries(ROLES.map((r) => [r, members.filter((m) => m.role === r).length])) as Record<MemberRole, number>,
    [members],
  );
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return members.filter(
      (m) =>
        (roleFilter === "all" || m.role === roleFilter) &&
        (!needle || [m.name, m.bkmsId, m.center, m.team ?? ""].some((s) => s.toLowerCase().includes(needle))),
    );
  }, [members, q, roleFilter]);

  return (
    <div className="space-y-4">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search name, BKMS ID, center or team"
        className={inputCls}
      />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {(["all", ...ROLES] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRoleFilter(r)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold",
              roleFilter === r ? "border-orange bg-orange-soft text-orange" : "border-card-border bg-card text-text",
            )}
          >
            {r === "all" ? `All ${members.length}` : `${ROLE_LABEL[r]} ${counts[r]}`}
          </button>
        ))}
      </div>

      {shown.length === 0 && <p className="py-8 text-center text-muted">No members match.</p>}

      {/* Phones: stacked cards */}
      <div className="space-y-3 sm:hidden">
        {shown.map((m) => (
          <Card key={m.id} className="space-y-3 p-4">
            <div>
              <p className="font-bold text-text">
                {m.name} {m.id === meId && <span className="text-xs font-semibold text-orange">(you)</span>}
              </p>
              <p className="text-sm text-muted">
                BKMS {m.bkmsId} · {m.center || "No center"}
                {m.team ? ` · ${m.team}` : ""}
                {` · Size ${m.size ?? "not set"}`}
              </p>
            </div>
            <RoleEditor m={m} isMe={m.id === meId} />
          </Card>
        ))}
      </div>

      {/* Desktop: table */}
      <Card className="hidden overflow-hidden sm:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-chip text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">BKMS ID</th>
              <th className="px-4 py-3">Center</th>
              <th className="px-4 py-3">Team</th>
              <th className="px-4 py-3">Size</th>
              <th className="px-4 py-3">Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-card-border">
            {shown.map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-3 font-semibold text-text">
                  {m.name} {m.id === meId && <span className="text-xs text-orange">(you)</span>}
                </td>
                <td className="px-4 py-3 tabular-nums text-muted">{m.bkmsId}</td>
                <td className="px-4 py-3 text-muted">{m.center}</td>
                <td className="px-4 py-3 text-muted">{m.team ?? "None"}</td>
                <td className="px-4 py-3 font-semibold text-text">{m.size ?? <span className="font-normal text-muted">Not set</span>}</td>
                <td className="px-4 py-3">
                  <RoleEditor m={m} isMe={m.id === meId} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

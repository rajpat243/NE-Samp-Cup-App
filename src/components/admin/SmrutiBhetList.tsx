"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckIcon, SearchIcon } from "@/components/icons";
import { Card, cn, EmptyState } from "@/components/ui";
import { TOURNAMENT_TZ } from "@/lib/live/derive";
import { CLOTHING_SIZES } from "@/lib/sizes";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { buttonCls, inputCls } from "./styles";
import { ROLE_LABEL } from "./shared";

export type BhetPerson = {
  id: string;
  name: string;
  center: string;
  bkmsId: string | null;
  role: string;
  shirtSize: string | null;
  receivedAt: string | null;
};

type DbRow = { id: string; profile_id: string | null; name: string; center: string; shirt_size: string | null; received_at: string | null };

const SHIRT_SIZES: readonly string[] = CLOTHING_SIZES;

type Status = "all" | "waiting" | "received";

const timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: TOURNAMENT_TZ });
// inputCls is w-full and cn() does not merge classes, so fixed width selects drop it.
const fitCls = inputCls.replace("w-full ", "");

/**
 * The smruti bhet table checklist. Changes go straight to the database from the
 * browser (admins only, enforced by row level security) and update the list in
 * place, so checking people off at a busy table never waits on a page reload.
 * Other admins' check offs arrive live.
 */
export function SmrutiBhetList({ initial }: { initial: BhetPerson[] }) {
  const [people, setPeople] = useState(initial);
  const [query, setQuery] = useState("");
  const [center, setCenter] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState<Status>("all");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());

  const patch = (id: string, fields: Partial<BhetPerson>) =>
    setPeople((list) => list.map((p) => (p.id === id ? { ...p, ...fields } : p)));

  // Live updates from other admins at the table.
  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const channel = supabase
      .channel("smruti-bhet")
      .on("postgres_changes", { event: "*", schema: "public", table: "smruti_bhet" }, (msg) => {
        if (msg.eventType === "DELETE") {
          const old = msg.old as Partial<DbRow>;
          if (old.id) setPeople((list) => list.filter((p) => p.id !== old.id));
          return;
        }
        const row = msg.new as DbRow;
        setPeople((list) => {
          const known = list.some((p) => p.id === row.id);
          if (known) return list.map((p) => (p.id === row.id ? { ...p, shirtSize: row.shirt_size, receivedAt: row.received_at } : p));
          // A volunteer another admin just added. New members show up on the next page load.
          if (row.profile_id) return list;
          const added: BhetPerson = { id: row.id, name: row.name, center: row.center, bkmsId: null, role: "volunteer", shirtSize: row.shirt_size, receivedAt: row.received_at };
          return [...list, added].sort((a, b) => a.name.localeCompare(b.name));
        });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const setWorking = (id: string, on: boolean) =>
    setBusy((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const toggle = async (p: BhetPerson) => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const received = !p.receivedAt;
    setError(null);
    patch(p.id, { receivedAt: received ? new Date().toISOString() : null });
    setWorking(p.id, true);
    const { data, error: e } = await supabase.rpc("set_smruti_bhet_received", { p_id: p.id, p_received: received });
    setWorking(p.id, false);
    if (e) {
      patch(p.id, { receivedAt: p.receivedAt });
      setError(`Couldn't save ${p.name}: ${e.message}`);
      return;
    }
    patch(p.id, { receivedAt: (data as DbRow).received_at });
  };

  const setSize = async (p: BhetPerson, size: string) => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    setError(null);
    patch(p.id, { shirtSize: size || null });
    const { error: e } = await supabase.from("smruti_bhet").update({ shirt_size: size || null }).eq("id", p.id);
    if (e) {
      patch(p.id, { shirtSize: p.shirtSize });
      setError(`Couldn't save the size for ${p.name}: ${e.message}`);
    }
  };

  const centers = useMemo(
    () => [...new Set(people.map((p) => p.center).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [people],
  );
  const q = query.trim().toLowerCase();
  const inCenter = people.filter((p) => (!center || p.center === center) && (!role || p.role === role));
  const shown = inCenter.filter(
    (p) =>
      (status === "all" || (status === "received") === Boolean(p.receivedAt)) &&
      (!q || p.name.toLowerCase().includes(q) || (p.bkmsId ?? "").toLowerCase().includes(q)),
  );
  const receivedCount = inCenter.filter((p) => p.receivedAt).length;
  const total = inCenter.length;
  const pct = total ? Math.round((receivedCount / total) * 100) : 0;

  return (
    <div className="space-y-4">
      <Card className="space-y-2 px-4 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-2xl font-extrabold text-navy tabular-nums" data-testid="bhet-count">
            {receivedCount} <span className="text-base font-semibold text-muted">of {total} received</span>
          </p>
          <span className="text-sm font-semibold text-muted">
            {[center || "All centers", role ? (ROLE_LABEL[role] ?? "Volunteers") : null].filter(Boolean).join(" · ")}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-chip" aria-hidden="true">
          <div className="h-full rounded-full bg-orange transition-all" style={{ width: `${pct}%` }} />
        </div>
      </Card>

      <label className="flex items-center gap-3 rounded-full bg-field px-5 py-3.5">
        <SearchIcon size={22} className="text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name or BKMS ID..."
          aria-label="Search people"
          className="w-full bg-transparent text-base text-text placeholder:text-muted focus:outline-none"
        />
      </label>

      <div className="grid grid-cols-3 gap-2">
        <select aria-label="Filter by center" value={center} onChange={(e) => setCenter(e.target.value)} className={cn(inputCls, "py-2.5")}>
          <option value="">All centers</option>
          {centers.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select aria-label="Filter by role" value={role} onChange={(e) => setRole(e.target.value)} className={cn(inputCls, "py-2.5")}>
          <option value="">All roles</option>
          <option value="player">Players</option>
          <option value="referee">Referees</option>
          <option value="scorekeeper">Scorekeepers</option>
          <option value="admin">Admins</option>
          <option value="volunteer">Volunteers</option>
        </select>
        <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as Status)} className={cn(inputCls, "py-2.5")}>
          <option value="all">Everyone</option>
          <option value="waiting">Not received</option>
          <option value="received">Received</option>
        </select>
      </div>

      {error && (
        <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-500" role="alert">
          {error}
        </p>
      )}

      {shown.length === 0 ? (
        <EmptyState message={q ? `Nobody matches "${query.trim()}".` : "Nobody here."} />
      ) : (
        <Card className="divide-y divide-card-border overflow-hidden">
          {shown.map((p) => (
            <PersonRow key={p.id} p={p} busy={busy.has(p.id)} onToggle={() => void toggle(p)} onSize={(s) => void setSize(p, s)} />
          ))}
        </Card>
      )}

      <AddVolunteer
        centers={centers}
        onAdded={(p) => setPeople((list) => (list.some((x) => x.id === p.id) ? list : [...list, p].sort((a, b) => a.name.localeCompare(b.name))))}
      />
    </div>
  );
}

function PersonRow({
  p,
  busy,
  onToggle,
  onSize,
}: {
  p: BhetPerson;
  busy: boolean;
  onToggle: () => void;
  onSize: (size: string) => void;
}) {
  const got = Boolean(p.receivedAt);
  const sizes = p.shirtSize && !SHIRT_SIZES.includes(p.shirtSize) ? [p.shirtSize, ...SHIRT_SIZES] : SHIRT_SIZES;
  return (
    <div className={cn("flex items-center gap-3 px-3 py-3 sm:px-4", got && "bg-live-soft/40")} data-testid="bhet-row">
      <button
        type="button"
        role="checkbox"
        aria-checked={got}
        aria-label={`${p.name} received`}
        disabled={busy}
        onClick={onToggle}
        className={cn(
          "grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 transition active:scale-95",
          got ? "border-live bg-live text-white" : "border-card-border bg-field text-transparent",
        )}
      >
        <CheckIcon size={24} />
      </button>
      <div className="min-w-0 flex-1">
        <p className="leading-tight font-bold break-words text-text">{p.name}</p>
        <p className="text-xs leading-snug text-muted">
          {[p.center || "No center", ROLE_LABEL[p.role] ?? "Volunteer", p.bkmsId ? `#${p.bkmsId}` : null].filter(Boolean).join(" · ")}
        </p>
        {got && p.receivedAt && (
          <p className="text-xs font-semibold text-live" suppressHydrationWarning>
            Received {timeFmt.format(new Date(p.receivedAt))}
          </p>
        )}
      </div>
      <select
        aria-label={`Size for ${p.name}`}
        value={p.shirtSize ?? ""}
        onChange={(e) => onSize(e.target.value)}
        className={cn(fitCls, "w-20 shrink-0 px-2 py-2 text-sm font-semibold")}
      >
        <option value="">Size</option>
        {sizes.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    </div>
  );
}

function AddVolunteer({ centers, onAdded }: { centers: string[]; onAdded: (p: BhetPerson) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [center, setCenter] = useState("");
  const [size, setSize] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    const n = name.trim();
    if (!n) {
      setMessage({ ok: false, text: "Enter the volunteer's name." });
      return;
    }
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    setSaving(true);
    const { data, error } = await supabase
      .from("smruti_bhet")
      .insert({ name: n, center: center.trim(), shirt_size: size || null })
      .select("id, profile_id, name, center, shirt_size, received_at")
      .single<DbRow>();
    setSaving(false);
    if (error || !data) {
      setMessage({ ok: false, text: `Couldn't add ${n}: ${error?.message ?? "no row returned"}` });
      return;
    }
    onAdded({ id: data.id, name: data.name, center: data.center, bkmsId: null, role: "volunteer", shirtSize: data.shirt_size, receivedAt: null });
    setMessage({ ok: true, text: `Added ${n}.` });
    setName("");
    setSize("");
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={cn(buttonCls("secondary"), "w-full")}>
        Add a volunteer
      </button>
    );
  }
  return (
    <Card className="space-y-3 px-4 py-4">
      <p className="font-bold text-navy">Add a volunteer</p>
      <p className="text-sm text-muted">For people who aren&apos;t in the app. Members are already on the list.</p>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" aria-label="Volunteer name" className={inputCls} />
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <input
          value={center}
          onChange={(e) => setCenter(e.target.value)}
          placeholder="Center"
          aria-label="Volunteer center"
          list="bhet-centers"
          className={inputCls}
        />
        <datalist id="bhet-centers">
          {centers.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <select aria-label="Volunteer size" value={size} onChange={(e) => setSize(e.target.value)} className={cn(fitCls, "w-24")}>
          <option value="">Size</option>
          {SHIRT_SIZES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
      {message && <p className={cn("text-sm", message.ok ? "text-live" : "text-red-500")}>{message.text}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={saving} onClick={() => void save()} className={cn(buttonCls("primary"), "flex-1")}>
          {saving ? "Adding…" : "Add"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={buttonCls("secondary")}>
          Done
        </button>
      </div>
    </Card>
  );
}

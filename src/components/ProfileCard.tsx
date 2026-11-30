import Image from "next/image";
import type { ReactNode } from "react";
import { avatarFor } from "@/lib/avatars";
import { BasketballIcon, BoltIcon, ReboundIcon, ShieldIcon, UsersIcon } from "./icons";
import { Card, Chip, SectionTitle } from "./ui";

export type ProfileView = {
  firstName: string;
  lastName: string;
  bkmsId: string;
  center: string;
  role: string;
  team: string | null;
  stats: { pts: number; reb: number; stl: number; blk: number };
};

export function toProfileView(m: {
  firstName: string;
  lastName: string;
  bkmsId: string;
  center: string;
  role: string;
  team: { name: string } | null;
  stats: ProfileView["stats"];
}): ProfileView {
  return {
    firstName: m.firstName,
    lastName: m.lastName,
    bkmsId: m.bkmsId,
    center: m.center,
    role: m.role,
    team: m.team?.name ?? null,
    stats: m.stats,
  };
}

function StatTile({ icon, tint, value, label }: { icon: ReactNode; tint: string; value: number; label: string }) {
  return (
    <Card className="flex flex-col items-center gap-2 px-3 py-5">
      <span className={`grid h-11 w-11 place-items-center rounded-full ${tint}`}>{icon}</span>
      <span className="text-3xl font-extrabold text-text tabular-nums">{value}</span>
      <span className="text-sm text-muted">{label}</span>
    </Card>
  );
}

export function ProfileCard({ p }: { p: ProfileView }) {
  return (
    <div className="space-y-6">
      <Card className="flex flex-col items-center gap-4 px-6 py-8 text-center">
        <Image
          src={avatarFor(p.bkmsId, p.role)}
          alt=""
          width={160}
          height={160}
          className="h-28 w-28 rounded-full bg-white shadow-card ring-[3px] ring-white outline-1 outline-offset-[3px] outline-card-border outline-solid"
        />
        <h2 className="text-2xl font-bold text-text">
          {p.firstName} {p.lastName}
        </h2>
        <div className="flex flex-wrap justify-center gap-2">
          <Chip>BKMS ID: {p.bkmsId}</Chip>
          <Chip>{p.center}</Chip>
          <Chip className="bg-orange-soft text-orange capitalize">{p.role}</Chip>
        </div>
        {p.team && (
          <span className="inline-flex items-center gap-2 rounded-full border border-card-border px-5 py-2.5 font-bold text-navy">
            <UsersIcon size={20} /> {p.team}
          </span>
        )}
      </Card>

      <div>
        <SectionTitle className="mb-4">Tournament Stats</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile icon={<BasketballIcon size={22} />} tint="bg-orange-soft text-orange" value={p.stats.pts} label="Points" />
          <StatTile icon={<ReboundIcon size={22} />} tint="bg-[#3b82f6]/15 text-[#3b82f6]" value={p.stats.reb} label="Rebounds" />
          <StatTile icon={<BoltIcon size={22} />} tint="bg-[#f59e0b]/15 text-[#e08a00]" value={p.stats.stl} label="Steals" />
          <StatTile icon={<ShieldIcon size={22} />} tint="bg-[#ef4444]/15 text-[#ef4444]" value={p.stats.blk} label="Blocks" />
        </div>
      </div>
    </div>
  );
}

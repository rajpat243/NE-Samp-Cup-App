/** Members sign in with their BKMS ID; Supabase Auth stores it as a hidden email. */
export const MEMBER_EMAIL_DOMAIN = "members.sampcup.com";

export type MemberRole = "player" | "scorekeeper" | "referee" | "admin";
export const MEMBER_ROLES: MemberRole[] = ["player", "scorekeeper", "referee", "admin"];

/** Trims and lowercases a BKMS ID; returns null if it isn't 1 to 20 letters or digits. */
export function normalizeBkmsId(raw: unknown): string | null {
  if (raw == null) return null;
  const id = String(raw).trim().toLowerCase();
  return /^[a-z0-9]{1,20}$/.test(id) ? id : null;
}

export function bkmsEmail(raw: unknown): string {
  const id = normalizeBkmsId(raw);
  if (!id) throw new Error("A BKMS ID can only contain letters and numbers.");
  return `${id}@${MEMBER_EMAIL_DOMAIN}`;
}

/** Which roles may open each restricted section. Admins can open everything. */
export const ROLE_GATES: { prefix: string; roles: MemberRole[] }[] = [
  { prefix: "/admin", roles: ["admin"] },
  { prefix: "/standings-reveal", roles: ["admin"] },
  { prefix: "/scorekeeper", roles: ["scorekeeper", "admin"] },
  { prefix: "/scoreboard", roles: ["scorekeeper", "admin"] },
  { prefix: "/referee", roles: ["referee", "admin"] },
];

export function gateFor(pathname: string) {
  return ROLE_GATES.find((g) => pathname === g.prefix || pathname.startsWith(`${g.prefix}/`)) ?? null;
}

export const PUBLIC_PATHS = ["/login"];
export function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

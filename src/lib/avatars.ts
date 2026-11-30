/**
 * Profile pictures. Each member gets one picked from their BKMS ID, so the same
 * person always sees the same picture and the set rotates across players.
 * Drop more files in public/avatars and list them here to widen the rotation.
 */
export const PLAYER_AVATARS = [
  "/avatars/player-1.webp",
  "/avatars/player-2.webp",
  "/avatars/player-3.webp",
  "/avatars/player-4.webp",
  "/avatars/player-5.webp",
  "/avatars/player-6.webp",
  "/avatars/player-7.webp",
];

/** Picture for refs, scorekeepers and admins. Until a staff picture is added they rotate like players. */
export const STAFF_AVATARS: string[] = [];

function hash(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function avatarFor(bkmsId: string, role: string): string {
  const set = role !== "player" && STAFF_AVATARS.length ? STAFF_AVATARS : PLAYER_AVATARS;
  return set[hash(bkmsId) % set.length];
}

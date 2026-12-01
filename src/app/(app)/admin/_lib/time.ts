/** The tournament runs in New England, so every admin time is shown in Eastern time. */
export const TOURNAMENT_TZ = "America/New_York";

export function fmtTime(iso: string | Date | null | undefined): string {
  if (!iso) return "No time";
  return new Intl.DateTimeFormat("en-US", { timeZone: TOURNAMENT_TZ, hour: "numeric", minute: "2-digit" }).format(
    new Date(iso),
  );
}

export function fmtDayTime(iso: string | Date | null | undefined): string {
  if (!iso) return "No time";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TOURNAMENT_TZ,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/**
 * Eastern wall clock "2027-01-18T09:00" to a UTC Date. Handles EST/EDT by
 * measuring the zone offset at that instant.
 */
export function easternToUtc(local: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) throw new Error("Use the format YYYY-MM-DDTHH:MM.");
  const [, y, mo, d, h, mi] = m.map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TOURNAMENT_TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(guess));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asEastern = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return new Date(guess + (guess - asEastern));
}

/** UTC ISO to the value a datetime-local input wants, in Eastern time. */
export function toEasternInput(iso: string | null) {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TOURNAMENT_TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const v = (t: string) => parts.find((p) => p.type === t)?.value;
  return `${v("year")}-${v("month")}-${v("day")}T${v("hour")}:${v("minute")}`;
}

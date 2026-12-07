/** Clothing sizes for the smruti bhet, smallest first. */
export const CLOTHING_SIZES = ["YS", "YM", "YL", "S", "M", "L", "XL", "2XL", "3XL"] as const;

const ALIASES: Record<string, string> = {
  SMALL: "S",
  MEDIUM: "M",
  MED: "M",
  LARGE: "L",
  XLARGE: "XL",
  EXTRALARGE: "XL",
  XXL: "2XL",
  XXLARGE: "2XL",
  XXXL: "3XL",
  XXXLARGE: "3XL",
  YOUTHS: "YS",
  YOUTHSMALL: "YS",
  YOUTHM: "YM",
  YOUTHMEDIUM: "YM",
  YOUTHL: "YL",
  YOUTHLARGE: "YL",
};

/**
 * Reads a size the way people type it in a sheet ("l", "Large", "XXL",
 * "Youth M", "2X-L") and returns the standard label, or null if it isn't one.
 */
export function normalizeSize(text: string): string | null {
  const key = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!key) return null;
  if ((CLOTHING_SIZES as readonly string[]).includes(key)) return key;
  return ALIASES[key] ?? null;
}

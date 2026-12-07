import { describe, expect, it } from "vitest";
import { describeLunch, suggestLunch } from "./lunch";

// Times in UTC; 16:00Z = 11:00 AM Eastern in January.
const at = (hhmm: string) => `2027-01-18T${hhmm}:00.000Z`;
const window = { start: at("16:30"), end: at("19:00") }; // 11:30 AM to 2:00 PM Eastern
const fmt = (iso: string) => iso.slice(11, 16);

describe("suggestLunch", () => {
  it("returns null without a lunch window", () => {
    expect(suggestLunch([at("17:00")], null)).toBeNull();
  });

  it("picks the largest gap inside the window", () => {
    // games 11:40, 12:00 (ends 12:20), 1:20 PM: the 12:20 to 1:20 gap wins
    const s = suggestLunch([at("16:40"), at("17:00"), at("18:20")], window);
    expect(s).toEqual({ kind: "gap", start: at("17:20"), end: at("18:20"), afterGame: at("17:00"), beforeGame: at("18:20") });
  });

  it("clips gaps to the window, including after the last game", () => {
    // only game at 12:00 PM: before = 11:30 to 12:00 (30), after = 12:20 to 2:00 (100)
    const s = suggestLunch([at("17:00")], window);
    expect(s).toMatchObject({ kind: "gap", start: at("17:20"), end: at("19:00"), afterGame: at("17:00"), beforeGame: null });
  });

  it("ignores gaps shorter than 30 minutes and says so when none fit", () => {
    const busy = ["16:20", "16:40", "17:00", "17:20", "17:40", "18:00", "18:20", "18:40"].map(at);
    expect(suggestLunch(busy, window)).toEqual({ kind: "none" });
    // a 20 minute gap (11:40 to 12:00) doesn't count
    const gappy = ["16:00", "16:20", "17:00", "17:20", "17:40", "18:00", "18:20", "18:40"].map(at);
    expect(suggestLunch(gappy, window)).toEqual({ kind: "none" });
  });

  it("breaks ties with the earliest gap", () => {
    // gaps 11:30 to 12:00 and 12:20 to 12:50: both 30 minutes, earliest wins
    const s = suggestLunch([at("17:00"), at("17:50"), at("18:10"), at("18:30"), at("18:50")], window);
    expect(s).toMatchObject({ kind: "gap", start: at("16:30"), end: at("17:00"), afterGame: null, beforeGame: at("17:00") });
  });

  it("skips games with no time and handles unsorted input", () => {
    const s = suggestLunch([at("18:20"), null, at("17:00"), at("16:40")], window);
    expect(s).toMatchObject({ start: at("17:20"), end: at("18:20") });
  });

  it("describes the suggestion", () => {
    const s = suggestLunch([at("16:40"), at("17:00"), at("18:20")], window)!;
    expect(describeLunch(s, fmt)).toEqual({ headline: "17:20 to 18:20", detail: "Between your 17:00 and 18:20 games" });
    expect(describeLunch({ kind: "none" }, fmt).headline).toBe("Grab food when you can");
  });
});

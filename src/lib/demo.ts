// Preview data used only until the database is wired up. Shown with ?demo=1.
import type { GameCardProps } from "@/components/GameCard";
import type { BracketRoundView } from "@/components/Bracket";

export const DEMO_GAMES: GameCardProps[] = [
  {
    time: "10:20 AM",
    court: "Court 2",
    status: "live",
    home: { name: "Edison Team 1", score: 14 },
    away: { name: "Boston Team 2", score: 11 },
    players: {
      home: [
        { name: "Dhruv P.", pts: 8, reb: 3, stl: 1, blk: 0, pf: 1 },
        { name: "Krish S.", pts: 4, reb: 5, stl: 0, blk: 1, pf: 2 },
        { name: "Aarav M.", pts: 2, reb: 1, stl: 2, blk: 0, pf: 0 },
      ],
      away: [
        { name: "Neel D.", pts: 7, reb: 2, stl: 0, blk: 0, pf: 3 },
        { name: "Yash B.", pts: 4, reb: 4, stl: 1, blk: 2, pf: 1 },
        { name: "Om V.", pts: 0, reb: 1, stl: 0, blk: 0, pf: 0 },
      ],
    },
  },
  {
    time: "10:40 AM",
    court: "Court 5",
    status: "upcoming",
    home: { name: "Hartford Team 1", score: null },
    away: { name: "Lowell Team 1", score: null },
  },
  {
    time: "9:40 AM",
    court: "Court 1",
    status: "final",
    home: { name: "South Boston Team 1", score: 21 },
    away: { name: "Worcester Team 3", score: 17 },
    players: {
      home: [
        { name: "Harsh K.", pts: 11, reb: 4, stl: 2, blk: 0, pf: 2 },
        { name: "Jay R.", pts: 10, reb: 6, stl: 0, blk: 1, pf: 4 },
      ],
      away: [
        { name: "Parth A.", pts: 9, reb: 3, stl: 1, blk: 0, pf: 5 },
        { name: "Rohan T.", pts: 8, reb: 2, stl: 0, blk: 1, pf: 1 },
      ],
    },
  },
];

const t = (name: string, abbr: string, seed: number, score: number | null) => ({ name, abbr, seed, score });

export const DEMO_BRACKET: BracketRoundView[] = [
  {
    title: "Semifinals",
    matches: [
      {
        top: t("Edison Team 1", "ET1", 1, 22),
        bottom: t("Lowell Team 1", "LT1", 4, 15),
        court: "Court 1",
        time: "Jan 18 · 3:00 PM",
        winner: "top",
      },
      {
        top: t("Hartford Team 1", "HT1", 2, 18),
        bottom: t("South Boston Team 1", "SB1", 3, 20),
        court: "Court 2",
        time: "Jan 18 · 3:00 PM",
        winner: "bottom",
      },
    ],
  },
  {
    title: "Final",
    matches: [
      {
        top: t("Edison Team 1", "ET1", 1, null),
        bottom: t("South Boston Team 1", "SB1", 3, null),
        court: "Court 1",
        time: "Jan 18 · 3:40 PM",
      },
    ],
  },
];

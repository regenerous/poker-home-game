import { describe, expect, it } from "vitest";
import { averageCents, setSavedGameMoney, standings } from "./standings";
import type { SavedGame } from "../types";

describe("standings", () => {
  it("rounds the per-game average the way the all-time mockup does", () => {
    expect(averageCents(6450, 6)).toBe(1075);
    expect(averageCents(4800, 6)).toBe(800);
    expect(averageCents(-800, 6)).toBe(-133);
    expect(averageCents(-3150, 5)).toBe(-630);
    expect(averageCents(-7300, 6)).toBe(-1217);
  });

  it("sums a night and keeps the table at zero", () => {
    const now = new Date(2026, 11, 13, 21, 30, 0);
    const game = (savedAt: string, hugoNet: number): SavedGame => ({
      id: savedAt,
      savedAt,
      buyInCents: 2000,
      sbCents: 10,
      bbCents: 25,
      players: [
        { id: "h", name: "Hugo", color: "#3b82f6", paidCash: false, buyInCents: 2000, finalCents: 2000 + hugoNet },
        { id: "m", name: "Mom", color: "#e0539a", paidCash: false, buyInCents: 2000, finalCents: 2000 - hugoNet },
      ],
    });
    const today = new Date(2026, 11, 13, 20, 0, 0).toISOString();
    const yesterday = new Date(2026, 11, 12, 20, 0, 0).toISOString();
    const games = [game(today, 500), game(yesterday, 1500)];
    const tonight = standings(games, "tonight", now);
    expect(tonight.map((r) => [r.name, r.netCents, r.games])).toEqual([
      ["Hugo", 500, 1],
      ["Mom", -500, 1],
    ]);
    const all = standings(games, "all", now);
    expect(all.reduce((s, r) => s + r.netCents, 0)).toBe(0);
    expect(all.find((r) => r.name === "Hugo")?.games).toBe(2);
    expect(all.find((r) => r.name === "Hugo")?.netCents).toBe(2000);
  });

  it("keeps play-money nights out of the real-money totals", () => {
    const now = new Date(2026, 11, 13, 21, 30, 0);
    const savedAt = new Date(2026, 11, 13, 20, 0, 0).toISOString();
    const night = (id: string, realMoney: boolean | undefined, hugoNet: number): SavedGame => ({
      id,
      savedAt,
      buyInCents: 2000,
      sbCents: 10,
      bbCents: 25,
      realMoney,
      players: [
        { id: "h", name: "Hugo", color: "#3b82f6", paidCash: false, buyInCents: 2000, finalCents: 2000 + hugoNet },
        { id: "m", name: "Mom", color: "#e0539a", paidCash: false, buyInCents: 2000, finalCents: 2000 - hugoNet },
      ],
    });
    const games = [night("cash", undefined, 500), night("fun", false, 1500)];
    expect(standings(games, "tonight", now, "real").find((row) => row.name === "Hugo")?.netCents).toBe(500);
    expect(standings(games, "tonight", now, "play").find((row) => row.name === "Hugo")?.netCents).toBe(1500);
    expect(standings(games, "all", now, "real").find((row) => row.name === "Hugo")?.games).toBe(1);
  });

  it("re-buckets a finished game when its money mode changes", () => {
    const now = new Date(2026, 11, 13, 21, 30, 0);
    const savedAt = new Date(2026, 11, 13, 20, 0, 0).toISOString();
    const games: SavedGame[] = [
      {
        id: "night",
        savedAt,
        buyInCents: 2000,
        sbCents: 10,
        bbCents: 25,
        realMoney: true,
        players: [
          { id: "h", name: "Hugo", color: "#3b82f6", paidCash: false, buyInCents: 2000, finalCents: 2500 },
          { id: "m", name: "Mom", color: "#e0539a", paidCash: false, buyInCents: 2000, finalCents: 1500 },
        ],
      },
    ];
    const switched = setSavedGameMoney(games, "night", false);
    expect(switched[0]?.realMoney).toBe(false);
    expect(standings(switched, "tonight", now, "real")).toEqual([]);
    expect(standings(switched, "tonight", now, "play").find((row) => row.name === "Hugo")?.netCents).toBe(500);
    const back = setSavedGameMoney(switched, "night", true);
    expect(standings(back, "tonight", now, "real").find((row) => row.name === "Hugo")?.netCents).toBe(500);
    expect(standings(back, "tonight", now, "play")).toEqual([]);
  });
});

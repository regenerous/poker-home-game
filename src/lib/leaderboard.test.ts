import { describe, expect, it } from "vitest";
import { cashedOutCents, chipsDealt, countedOnTable, playerInCents, potCents, tableTargetCents } from "./game";
import { cashOutLine, formatDuration, leaderboardShareText, rankMarker, resultDetail, resultMeta, rankPlayers } from "./leaderboard";
import type { GamePlayer, SnapChip } from "../types";

const blue: SnapChip = {
  id: "blue",
  name: "Blue",
  label: 50,
  rim: "#2d6fe3",
  stripe: "#fff",
  ink: "#123",
  valueCents: 50,
  owned: 100,
  included: true,
  weightCg: 1000,
};

function person(partial: Partial<GamePlayer> & Pick<GamePlayer, "id" | "name">): GamePlayer {
  return {
    color: "#3b82f6",
    paidCash: false,
    buyIns: 1,
    countMode: "chips",
    chipCounts: {},
    chipWeights: {},
    totalCents: 0,
    confirmed: false,
    ...partial,
  };
}

describe("leaderboard", () => {
  it("shares a rank when nets tie and skips the next place", () => {
    const ranked = rankPlayers([
      { id: "a", name: "Ada", color: "#111", buyInCents: 2000, finalCents: 3000 },
      { id: "b", name: "Bea", color: "#222", buyInCents: 2000, finalCents: 3000 },
      { id: "c", name: "Cy", color: "#333", buyInCents: 2000, finalCents: 1000 },
      { id: "d", name: "Di", color: "#444", buyInCents: 2000, finalCents: 2000 },
    ]);
    expect(ranked.map((p) => [p.name, p.rank, p.netCents])).toEqual([
      ["Ada", 1, 1000],
      ["Bea", 1, 1000],
      ["Di", 3, 0],
      ["Cy", 4, -1000],
    ]);
    expect(rankMarker(1)).toBe("🥇");
    expect(rankMarker(2)).toBe("🥈");
    expect(rankMarker(3)).toBe("🥉");
    expect(rankMarker(4)).toBe("4");
    const text = leaderboardShareText(ranked, "Dec 13, 2026 at 5:20 PM");
    expect(text.startsWith("Home Game • Final Results")).toBe(true);
    expect(text).toContain("🥇 Ada");
    expect(text).toContain("🥇 Bea");
    expect(text).not.toMatch(/api key|sk-/i);
  });

  it("describes buy-ins, a late join, a cash-out, and how long the game ran", () => {
    expect(resultDetail({ buyIns: 1 })).toBe("1 buy-in");
    expect(resultDetail({ buyIns: 2, joinedLate: true })).toBe("2 buy-ins • joined late");
    const cashed = resultDetail({ buyIns: 1, cashedOutAt: "2026-12-13T21:42:00" });
    expect(cashed.startsWith("1 buy-in • cashed out ")).toBe(true);
    const start = new Date("2026-12-13T14:00:00");
    const end = new Date("2026-12-13T17:21:00");
    expect(formatDuration(start, end)).toBe("3h 21m");
    expect(resultMeta(1000, start, end)).toBe("$10.00 buy-in • 3h 21m");
  });
});

describe("late join and cash-out", () => {
  it("counts a late joiner's chips and a later rebuy without double-dealing the opening stack", () => {
    const hugo = person({ id: "h", name: "Hugo" });
    const mom = person({ id: "m", name: "Mom" });
    const alex = person({
      id: "a",
      name: "Alex",
      joinedAt: "2026-12-13T21:00:00.000Z",
      openingChips: { blue: 2 },
    });
    const rebuys = [{ playerId: "a", cents: 500, chips: { blue: 1 } }];
    expect(chipsDealt([hugo, mom, alex], { blue: 4 }, rebuys)).toEqual({ blue: 4 + 4 + 2 + 1 });
    expect(playerInCents(alex, 2000, rebuys)).toBe(2500);
    expect(potCents({ players: [hugo, mom, alex], buyInCents: 2000, rebuys })).toBe(2000 * 3 + 500);
  });

  it("locks a cash-out in chips, dollars, and weight, and drops that stack from the table target", () => {
    const chips = [blue];
    const hugo = person({ id: "h", name: "Hugo", chipCounts: { blue: 40 } });
    const byChips = person({ id: "c", name: "Chip", cashedOutAt: "2026-12-13T22:00:00.000Z", chipCounts: { blue: 10 } });
    const byDollars = person({ id: "d", name: "Dollar", cashedOutAt: "2026-12-13T22:01:00.000Z", countMode: "total", totalCents: 2500 });
    const byWeight = person({
      id: "w",
      name: "Weight",
      cashedOutAt: "2026-12-13T22:02:00.000Z",
      countMode: "weight",
      chipWeights: { blue: 20_000 },
    });
    const game = { players: [hugo, byChips, byDollars, byWeight], buyInCents: 2000, rebuys: [] };
    expect(cashedOutCents(game, chips)).toBe(10 * 50 + 2500 + 20 * 50);
    expect(tableTargetCents(game, chips)).toBe(8000 - (500 + 2500 + 1000));
    expect(countedOnTable(game, chips)).toBe(2000);
    expect(potCents(game) - cashedOutCents(game, chips)).toBe(tableTargetCents(game, chips));
  });

  it("keeps a full night at zero when someone joins late, rebuys, and someone else cashes out", () => {
    const chips = [blue];
    const hugo = person({ id: "h", name: "Hugo", chipCounts: { blue: 70 } });
    const mom = person({ id: "m", name: "Mom", chipCounts: { blue: 60 } });
    const alex = person({
      id: "a",
      name: "Alex",
      joinedAt: "2026-12-13T21:00:00.000Z",
      openingChips: { blue: 40 },
      chipCounts: { blue: 20 },
    });
    const dad = person({
      id: "d",
      name: "Dad",
      cashedOutAt: "2026-12-13T22:00:00.000Z",
      countMode: "total",
      totalCents: 2500,
    });
    const rebuys = [{ playerId: "m", cents: 2000, chips: { blue: 40 } }];
    const game = { players: [hugo, mom, alex, dad], buyInCents: 2000, rebuys };
    const pot = potCents(game);
    expect(pot).toBe(10_000);
    expect(tableTargetCents(game, chips)).toBe(7500);
    expect(countedOnTable(game, chips)).toBe(7500);
    const nets = game.players.map((p) => {
      const finalCents = p.countMode === "total" ? p.totalCents : (p.chipCounts.blue ?? 0) * 50;
      return finalCents - playerInCents(p, 2000, rebuys);
    });
    expect(nets.reduce((s, n) => s + n, 0)).toBe(0);
    expect(cashOutLine({ name: "Dad", paidCash: false, buyInCents: 2000, finalCents: 2500 })).toMatch(/up \$5\.00/);
    expect(cashOutLine({ name: "Li", paidCash: true, buyInCents: 2000, finalCents: 0 })).toMatch(/keeps the \$20\.00/);
  });
});

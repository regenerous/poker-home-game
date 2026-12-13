import { describe, expect, it } from "vitest";
import {
  cashCollectedCents,
  chipsDealt,
  chipsRemaining,
  colorsOverOwned,
  countedCents,
  dollarsForTotalMode,
  handoffFits,
  handoffStatus,
  handoffValue,
  handoffWarning,
  playerInCents,
  playerStackCents,
  potCents,
  savedPlayers,
  seatsFromGame,
  suggestHandoff,
} from "./game";
import { defaultChipSet, valueCents } from "./chips";
import { standings } from "./standings";
import type { Game, GamePlayer, SavedGame, SnapChip } from "../types";

describe("saved finals", () => {
  it("keeps a weight-mode stack, and the night still sums to zero", () => {
    const chips: SnapChip[] = [
      face("blue", 50, 1000),
      face("black", 100, 1100),
    ];
    const dad = seat("dad", "Dad", {
      countMode: "weight",
      chipWeights: { blue: 25_000 },
      chipCounts: {},
    });
    const mom = seat("mom", "Mom", { countMode: "total", totalCents: 2000 });
    const hugo = seat("hugo", "Hugo", { countMode: "chips", chipCounts: { black: 27, blue: 1 } });
    const game = night([hugo, mom, dad], chips);

    expect(playerStackCents(dad, chips)).toBe(1250);
    expect(savedPlayers(game, chips).find((p) => p.name === "Dad")?.finalCents).toBe(1250);
    expect(seatsFromGame(game, chips).map((s) => s.finalCents)).toEqual(savedPlayers(game, chips).map((p) => p.finalCents));
    expect(countedCents(game, chips)).toBe(potCents(game));

    const saved: SavedGame = {
      id: "night",
      savedAt: "2026-12-13T20:00:00.000Z",
      buyInCents: 2000,
      sbCents: 10,
      bbCents: 25,
      players: savedPlayers(game, chips),
    };
    expect(standings([saved], "all").reduce((sum, row) => sum + row.netCents, 0)).toBe(0);
  });

  it("keeps a typed dollar total when the other modes were left blank", () => {
    const chips = [face("blue", 50, 1000)];
    const typed = seat("sam", "Sam", { countMode: "chips", totalCents: 5000 });
    expect(dollarsForTotalMode(typed, chips)).toBe(5000);
    const counted = seat("sam", "Sam", { countMode: "chips", totalCents: 5000, chipCounts: { blue: 4 } });
    expect(dollarsForTotalMode(counted, chips)).toBe(200);
    const weighed = seat("dad", "Dad", { countMode: "weight", totalCents: 5000, chipWeights: { blue: 20_000 } });
    expect(dollarsForTotalMode(weighed, chips)).toBe(1000);
  });

  it("saves the same rounded count the weight screen shows when the scale is a little off", () => {
    const chips = [face("red", 5, 1000)];
    const player = seat("dad", "Dad", { countMode: "weight", chipWeights: { red: 2300 } });
    const game = night([player], chips);
    expect(playerStackCents(player, chips)).toBe(10);
    expect(savedPlayers(game, chips)[0]?.finalCents).toBe(10);
  });
});

function face(id: string, valueCents: number, weightCg: number): SnapChip {
  return {
    id,
    name: id,
    label: valueCents,
    rim: "#111111",
    stripe: "#ffffff",
    ink: "#111111",
    valueCents,
    owned: 100,
    included: true,
    weightCg,
  };
}

function seat(id: string, name: string, partial: Partial<GamePlayer>): GamePlayer {
  return {
    id,
    name,
    color: "#3b82f6",
    paidCash: false,
    buyIns: 1,
    countMode: "chips",
    chipCounts: {},
    chipWeights: {},
    totalCents: 0,
    confirmed: true,
    ...partial,
  };
}

function night(players: GamePlayer[], chips: SnapChip[]): Game {
  return {
    id: "g",
    step: "settle",
    buyInCents: 2000,
    sbCents: 10,
    bbCents: 25,
    players,
    stack: null,
    stackKey: null,
    chips,
    rebuys: [],
    paid: {},
    countingId: null,
  };
}

describe("coloring up", () => {
  it("keeps the dollar total when whites become a black, and the night still sums to zero", () => {
    const chips: SnapChip[] = [
      face("white", 100, 0),
      face("black", 2000, 0),
    ];
    const colored = seat("hugo", "Hugo", { chipCounts: { white: 0, black: 1 } });
    const plain = seat("mom", "Mom", { chipCounts: { white: 20 } });
    expect(playerStackCents(colored, chips)).toBe(2000);
    expect(playerStackCents(plain, chips)).toBe(2000);
    const game = night([colored, plain], chips);
    expect(countedCents(game, chips)).toBe(potCents(game));
    const nets = seatsFromGame(game, chips).map((s) => s.finalCents - s.buyInCents);
    expect(nets.reduce((sum, net) => sum + net, 0)).toBe(0);
    expect(colorsOverOwned([colored, plain], chips)).toEqual([]);
    const tooMany = seat("sam", "Sam", { chipCounts: { black: 3 } });
    expect(colorsOverOwned([{ ...tooMany, chipCounts: { black: 3 } }, colored], chips.map((c) => (c.id === "black" ? { ...c, owned: 1 } : c)))).toEqual([
      { id: "black", name: "black", counted: 4, owned: 1 },
    ]);
  });
});

describe("rebuys", () => {
  const chips: SnapChip[] = defaultChipSet().chips.map((c) => ({
    ...c,
    valueCents: valueCents(c.label, "cents"),
  }));

  it("adds a custom rebuy on top of the opening buy-in", () => {
    const player = { id: "hugo", buyIns: 1 };
    const rebuys = [{ playerId: "hugo", cents: 1500, chips: { black: 15 } }];
    expect(playerInCents(player, 2000, rebuys)).toBe(3500);
  });

  it("adds a paid rebuy to the cash in the bank and the chips out of the box", () => {
    const ethan = seat("ethan", "Ethan", { paidCash: true, buyIns: 1 });
    const mom = seat("mom", "Mom", { paidCash: false, buyIns: 1 });
    const rebuys = [{ playerId: "ethan", cents: 1500, chips: { black: 10, blue: 10 } }];
    const game = { players: [ethan, mom], buyInCents: 1000, rebuys };
    expect(playerInCents(ethan, 1000, rebuys)).toBe(2500);
    expect(cashCollectedCents(game)).toBe(2500);
    expect(potCents(game)).toBe(3500);
    const dealt = chipsDealt([ethan, mom], { black: 10 }, rebuys);
    expect(dealt.black).toBe(10 + 10 + 10);
    expect(dealt.blue).toBe(10);
  });

  it("keeps a late joiner's custom stake instead of the table buy-in", () => {
    const player = seat("leo", "Leo", { buyIns: 1, stakeCents: 1500 });
    expect(playerInCents(player, 1000, [])).toBe(1500);
    expect(playerInCents({ ...player, stakeCents: 1500 }, 1000, [{ playerId: "leo", cents: 1000, chips: {} }])).toBe(2500);
  });

  it("suggests a starting stack from the chips still in the box", () => {
    const stack = { white: 15, red: 17, green: 8, blue: 8, black: 8, pink: 1, yellow: 0 };
    const players = [{ openingChips: null }, { openingChips: null }];
    const left = chipsRemaining(chips, players, stack, []);
    const suggestion = suggestHandoff(2000, chips, left);
    expect(suggestion.exact).toBe(true);
    expect(handoffValue(suggestion.counts, chips)).toBe(2000);
    expect(handoffFits(suggestion.counts, left)).toBe(true);
    expect(handoffStatus(2000, 2000)).toEqual({ tone: "ok", label: "$20.00 of $20.00 ✓" });
    expect(handoffStatus(1800, 2000).label).toBe("$2.00 short");
    expect(handoffStatus(2150, 2000).label).toBe("$1.50 over");
  });

  it("names the colors the box can no longer spare", () => {
    const left = Object.fromEntries(chips.map((chip) => [chip.id, chip.id === "pink" || chip.id === "yellow" ? chip.owned : 0]));
    const suggestion = suggestHandoff(15, chips, left);
    expect(suggestion.exact).toBe(false);
    expect(suggestion.shortNames).toContain("White");
    expect(handoffWarning(suggestion.shortNames, 15)).toMatch(/^Box is short on .+ Pick other chips\.$/);
    expect(suggestion.counts.white ?? 0).toBe(0);
    expect(handoffFits(suggestion.counts, left)).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { chipsFromStreet, chipsFromStreets, clearStreetsBefore, contributionLayers, settlePots, type PotEntrant } from "./pots";

const hand = (rows: [string, number, boolean?][]): PotEntrant[] =>
  rows.map(([name, putIn, folded]) => ({ id: name, name, putIn, folded: !!folded }));

function paid(split: ReturnType<typeof settlePots>, id: string): number {
  return split.payouts.find((row) => row.playerId === id)?.amount ?? 0;
}

describe("side pots", () => {
  it("splits the home-game hand into 1,300, 1,350, and 900", () => {
    const players = hand([
      ["Mike", 300],
      ["Sarah", 750],
      ["Hugo", 1200],
      ["Dave", 1200],
      ["Lisa", 100, true],
    ]);
    const split = settlePots(players, [["Sarah"], ["Hugo", "Dave"], ["Mike"]], null);
    expect(split.total).toBe(3550);
    expect(split.pots.map((pot) => [pot.name, pot.amount, pot.eligibleIds, pot.winnerIds])).toEqual([
      ["Main pot", 1300, ["Mike", "Sarah", "Hugo", "Dave"], ["Sarah"]],
      ["Side pot 1", 1350, ["Sarah", "Hugo", "Dave"], ["Sarah"]],
      ["Side pot 2", 900, ["Hugo", "Dave"], ["Hugo", "Dave"]],
    ]);
    expect(split.pots[2].awards).toEqual([
      { playerId: "Hugo", amount: 450 },
      { playerId: "Dave", amount: 450 },
    ]);
    expect(paid(split, "Sarah")).toBe(2650);
    expect(paid(split, "Hugo")).toBe(450);
    expect(paid(split, "Dave")).toBe(450);
    expect(paid(split, "Mike")).toBe(0);
    expect(paid(split, "Lisa")).toBe(0);
    expect(split.payouts.reduce((sum, row) => sum + row.amount, 0)).toBe(3550);
  });

  it("gives every pot to the only player who did not fold", () => {
    const players = hand([
      ["Mike", 300, true],
      ["Sarah", 750],
      ["Lisa", 100, true],
    ]);
    const split = settlePots(players, [["Sarah"]], null);
    expect(paid(split, "Sarah")).toBe(1150);
    expect(paid(split, "Mike")).toBe(0);
    expect(split.pots.every((pot) => pot.winnerIds.join() === "Sarah")).toBe(true);
  });

  it("splits every pot when everyone still in is tied", () => {
    const players = hand([
      ["Mike", 100],
      ["Sarah", 100],
      ["Hugo", 100],
    ]);
    const split = settlePots(players, [["Mike", "Sarah", "Hugo"]], null);
    expect(split.pots).toHaveLength(1);
    expect(split.pots[0].amount).toBe(300);
    expect(paid(split, "Mike")).toBe(100);
    expect(paid(split, "Sarah")).toBe(100);
    expect(paid(split, "Hugo")).toBe(100);
  });

  it("returns chips nobody else could match", () => {
    const players = hand([
      ["Sarah", 200],
      ["Hugo", 50],
    ]);
    const split = settlePots(players, [["Hugo"], ["Sarah"]], null);
    expect(split.returned).toEqual([{ playerId: "Sarah", amount: 150 }]);
    expect(split.pots).toHaveLength(1);
    expect(split.pots[0].amount).toBe(100);
    expect(paid(split, "Hugo")).toBe(100);
    expect(paid(split, "Sarah")).toBe(150);
    expect(split.payouts.reduce((sum, row) => sum + row.amount, 0)).toBe(250);
  });

  it("gives an odd chip to the tied player nearest left of the button", () => {
    const players = hand([
      ["Mike", 50],
      ["Sarah", 50],
      ["Hugo", 1, true],
    ]);
    const split = settlePots(players, [["Mike", "Sarah"]], "Mike");
    expect(split.oddChip).toBe("button");
    expect(split.pots[0].amount).toBe(101);
    expect(paid(split, "Sarah")).toBe(51);
    expect(paid(split, "Mike")).toBe(50);
  });

  it("uses seat order for an odd chip when the button is unknown", () => {
    const players = hand([
      ["Mike", 50],
      ["Sarah", 50],
      ["Hugo", 1, true],
    ]);
    const split = settlePots(players, [["Mike", "Sarah"]], null);
    expect(split.oddChip).toBe("seat");
    expect(paid(split, "Mike")).toBe(51);
    expect(paid(split, "Sarah")).toBe(50);
  });

  it("merges layers that the same players can win", () => {
    const players = hand([
      ["Lisa", 100, true],
      ["Mike", 300],
      ["Sarah", 300],
    ]);
    const split = settlePots(players, [["Sarah"], ["Mike"]], null);
    expect(split.pots).toHaveLength(1);
    expect(split.pots[0].amount).toBe(700);
    expect(split.pots[0].eligibleIds).toEqual(["Mike", "Sarah"]);
    expect(paid(split, "Sarah")).toBe(700);
  });

  it("colors each contribution by the pot those chips entered", () => {
    const players = hand([
      ["Mike", 300],
      ["Sarah", 750],
      ["Hugo", 1200],
      ["Dave", 1200],
      ["Lisa", 100, true],
    ]);
    expect(contributionLayers(players, "Sarah")).toEqual([
      { potIndex: 0, amount: 300 },
      { potIndex: 1, amount: 450 },
    ]);
    expect(contributionLayers(players, "Hugo")).toEqual([
      { potIndex: 0, amount: 300 },
      { potIndex: 1, amount: 450 },
      { potIndex: 2, amount: 450 },
    ]);
    expect(contributionLayers(players, "Lisa")).toEqual([{ potIndex: 0, amount: 100 }]);
  });

  it("adds a starting pot to the main pot and leaves the side pots alone", () => {
    const players = hand([
      ["Mike", 300],
      ["Sarah", 750],
      ["Hugo", 1200],
      ["Dave", 1200],
      ["Lisa", 100, true],
    ]);
    const split = settlePots(players, [["Sarah"], ["Hugo", "Dave"], ["Mike"]], null, 500);
    expect(split.total).toBe(4050);
    expect(split.returned).toEqual([]);
    expect(split.pots.map((pot) => [pot.name, pot.amount, pot.eligibleIds, pot.winnerIds])).toEqual([
      ["Main pot", 1800, ["Mike", "Sarah", "Hugo", "Dave"], ["Sarah"]],
      ["Side pot 1", 1350, ["Sarah", "Hugo", "Dave"], ["Sarah"]],
      ["Side pot 2", 900, ["Hugo", "Dave"], ["Hugo", "Dave"]],
    ]);
    expect(split.pots[2].awards).toEqual([
      { playerId: "Hugo", amount: 450 },
      { playerId: "Dave", amount: 450 },
    ]);
    expect(paid(split, "Sarah")).toBe(3150);
    expect(paid(split, "Hugo")).toBe(450);
    expect(paid(split, "Dave")).toBe(450);
    expect(paid(split, "Mike")).toBe(0);
    expect(paid(split, "Lisa")).toBe(0);
    expect(split.payouts.reduce((sum, row) => sum + row.amount, 0)).toBe(4050);
    expect(contributionLayers(players, "Sarah", 500)).toEqual([
      { potIndex: 0, amount: 300 },
      { potIndex: 1, amount: 450 },
    ]);
  });

  it("keeps a starting pot of zero the same as leaving it out", () => {
    const players = hand([
      ["Mike", 300],
      ["Sarah", 750],
      ["Hugo", 1200],
      ["Dave", 1200],
      ["Lisa", 100, true],
    ]);
    const ranks = [["Sarah"], ["Hugo", "Dave"], ["Mike"]];
    expect(settlePots(players, ranks, null, 0)).toEqual(settlePots(players, ranks, null));
  });

  it("never returns the starting pot as uncalled chips", () => {
    const players = hand([
      ["Sarah", 200],
      ["Hugo", 50],
    ]);
    const split = settlePots(players, [["Hugo"], ["Sarah"]], null, 500);
    expect(split.returned).toEqual([{ playerId: "Sarah", amount: 150 }]);
    expect(split.pots).toHaveLength(1);
    expect(split.pots[0].amount).toBe(600);
    expect(split.pots[0].eligibleIds).toEqual(["Sarah", "Hugo"]);
    expect(paid(split, "Hugo")).toBe(600);
    expect(paid(split, "Sarah")).toBe(150);
    expect(split.total).toBe(750);
    expect(split.payouts.reduce((sum, row) => sum + row.amount, 0)).toBe(750);
  });

  it("lets every player still in win the starting pot when someone put in nothing more", () => {
    const players = hand([
      ["Mike", 0],
      ["Sarah", 300],
      ["Hugo", 300],
    ]);
    const split = settlePots(players, [["Mike"], ["Sarah"], ["Hugo"]], null, 500);
    expect(split.pots.map((pot) => [pot.name, pot.amount, pot.eligibleIds, pot.winnerIds])).toEqual([
      ["Main pot", 500, ["Mike", "Sarah", "Hugo"], ["Mike"]],
      ["Side pot 1", 600, ["Sarah", "Hugo"], ["Sarah"]],
    ]);
    expect(paid(split, "Mike")).toBe(500);
    expect(paid(split, "Sarah")).toBe(600);
    expect(contributionLayers(players, "Sarah", 500)).toEqual([{ potIndex: 1, amount: 300 }]);
  });

  it("splits the same when each player's streets add up to the hand totals", () => {
    const streets: Record<string, number[]> = {
      Mike: [100, 200, 0, 0],
      Sarah: [300, 200, 250, 0],
      Hugo: [300, 200, 250, 450],
      Dave: [400, 100, 250, 450],
      Lisa: [100, 0, 0, 0],
    };
    const totals = hand([
      ["Mike", 300],
      ["Sarah", 750],
      ["Hugo", 1200],
      ["Dave", 1200],
      ["Lisa", 100, true],
    ]);
    const fromStreets = totals.map((player) => ({
      ...player,
      putIn: chipsFromStreets(streets[player.name] ?? []),
    }));
    expect(fromStreets.map((player) => player.putIn)).toEqual(totals.map((player) => player.putIn));
    const ranks = [["Sarah"], ["Hugo", "Dave"], ["Mike"]];
    expect(settlePots(fromStreets, ranks, null, 500)).toEqual(settlePots(totals, ranks, null, 500));
    expect(settlePots(fromStreets, ranks, null, 0)).toEqual(settlePots(totals, ranks, null));
  });

  it("counts only the all-in street and the streets after it", () => {
    expect(chipsFromStreet([100, 200, 50, 25], 1)).toBe(275);
    expect(chipsFromStreet([100, 200, 50, 25], 3)).toBe(25);
    expect(clearStreetsBefore(["100", "200", "50", "25"], 1)).toEqual(["", "200", "50", "25"]);
    const streets: Record<string, number[]> = {
      Mike: [900, 100, 200, 0],
      Sarah: [900, 300, 200, 250],
      Hugo: [900, 300, 450, 450],
      Dave: [900, 400, 350, 450],
      Lisa: [900, 100, 0, 0],
    };
    const totals = hand([
      ["Mike", 300],
      ["Sarah", 750],
      ["Hugo", 1200],
      ["Dave", 1200],
      ["Lisa", 100, true],
    ]);
    const fromFlop = totals.map((player) => ({
      ...player,
      putIn: chipsFromStreet(streets[player.name] ?? [], 1),
    }));
    expect(fromFlop.map((player) => player.putIn)).toEqual(totals.map((player) => player.putIn));
    const ranks = [["Sarah"], ["Hugo", "Dave"], ["Mike"]];
    expect(settlePots(fromFlop, ranks, null, 500)).toEqual(settlePots(totals, ranks, null, 500));
  });
});

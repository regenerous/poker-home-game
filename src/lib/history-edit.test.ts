import { describe, expect, it } from "vitest";
import { seatsFromSaved } from "./game";
import { applySavedGameEdit, replaceSavedGame, savedGameBalance, savedGameEditError } from "./history-edit";
import { settleWithFamilies, settlementShareLines } from "./settle";
import { standings } from "./standings";
import type { SavedGame } from "../types";

const night = (patch: Partial<SavedGame> = {}): SavedGame => ({
  id: "night",
  savedAt: "2026-12-21T22:00:00.000Z",
  buyInCents: 2000,
  sbCents: 10,
  bbCents: 25,
  realMoney: true,
  startedAt: "2026-12-21T18:00:00.000Z",
  endedAt: "2026-12-21T21:30:00.000Z",
  families: [{ id: "fam", name: "Parents", memberIds: ["h", "s"] }],
  players: [
    { id: "h", name: "Hugo", color: "#3b82f6", paidCash: false, buyInCents: 2000, finalCents: 2500, buyIns: 1 },
    { id: "s", name: "Sarah", color: "#22c55e", paidCash: false, buyInCents: 2000, finalCents: 1500, buyIns: 1 },
  ],
  ...patch,
});

describe("editing a saved game", () => {
  it("keeps the original id, date, and money mode", () => {
    const original = night({ realMoney: false });
    const edited = applySavedGameEdit(original, {
      ...original,
      id: "other",
      savedAt: "2026-12-30T00:00:00.000Z",
      realMoney: true,
      players: original.players.map((player) => (player.id === "h" ? { ...player, finalCents: 3000, buyInCents: 2000 } : { ...player, finalCents: 1000 })),
    });
    expect(edited.id).toBe("night");
    expect(edited.savedAt).toBe(original.savedAt);
    expect(edited.realMoney).toBe(false);
    expect(edited.startedAt).toBe(original.startedAt);
  });

  it("recalculates standings and settlement after a corrected count", () => {
    const original = night();
    const edited = applySavedGameEdit(original, {
      ...original,
      players: [
        { ...original.players[0], finalCents: 1000 },
        { ...original.players[1], finalCents: 3000 },
      ],
    });
    const history = replaceSavedGame([original], edited);
    const now = new Date("2026-12-21T23:00:00.000Z");
    expect(standings(history, "tonight", now, "real").find((row) => row.name === "Sarah")?.netCents).toBe(1000);
    expect(standings(history, "tonight", now, "real").find((row) => row.name === "Hugo")?.netCents).toBe(-1000);
    const settlement = settleWithFamilies(seatsFromSaved(edited), []);
    expect(settlement.payments.map((payment) => `${payment.fromName} pays ${payment.toName} ${payment.amountCents}`)).toEqual([
      "Hugo pays Sarah 1000",
    ]);
  });

  it("drops a removed player from the game and from a family that would be left alone", () => {
    const original = night({
      players: [
        ...night().players,
        { id: "m", name: "Mom", color: "#e0539a", paidCash: false, buyInCents: 2000, finalCents: 2000, buyIns: 1 },
      ],
    });
    const edited = applySavedGameEdit(original, {
      ...original,
      players: original.players.filter((player) => player.id !== "s").map((player) =>
        player.id === "h" ? { ...player, finalCents: 2000 } : player,
      ),
    });
    expect(edited.players.map((player) => player.name)).toEqual(["Hugo", "Mom"]);
    expect(edited.families).toEqual([]);
    expect(savedGameBalance(edited).balanced).toBe(true);
  });

  it("flags a count that does not match the buy-ins", () => {
    const game = night({
      players: [
        { id: "h", name: "Hugo", color: "#3b82f6", paidCash: false, buyInCents: 2000, finalCents: 2500 },
        { id: "s", name: "Sarah", color: "#22c55e", paidCash: false, buyInCents: 2000, finalCents: 1400 },
      ],
    });
    expect(savedGameBalance(game)).toEqual({ potCents: 4000, countedCents: 3900, balanced: false });
    expect(savedGameEditError(game)).toBe("Chip counts don't match the buy-ins.");
  });

  it("leaves a play-money game in the play standings after an edit", () => {
    const original = night({ realMoney: false });
    const edited = applySavedGameEdit(original, {
      ...original,
      players: [
        { ...original.players[0], name: "Hugh", finalCents: 2200 },
        { ...original.players[1], finalCents: 1800 },
      ],
    });
    const now = new Date("2026-12-21T23:00:00.000Z");
    const history = replaceSavedGame([original], edited);
    expect(standings(history, "tonight", now, "play").find((row) => row.name === "Hugh")?.netCents).toBe(200);
    expect(standings(history, "tonight", now, "real")).toEqual([]);
  });

  it("settles and shares the families saved on that game only", () => {
    const original = night({
      families: [],
      players: [
        { id: "h", name: "Hugo", color: "#3b82f6", paidCash: false, buyInCents: 2000, finalCents: 1500, buyIns: 1 },
        { id: "m", name: "Mom", color: "#e0539a", paidCash: false, buyInCents: 2000, finalCents: 3000, buyIns: 1 },
        { id: "d", name: "Dad", color: "#f59e0b", paidCash: false, buyInCents: 2000, finalCents: 1500, buyIns: 1 },
      ],
    });
    const other = night({ id: "other", families: [{ id: "keep", name: "Keep", memberIds: ["h", "s"] }] });
    const edited = applySavedGameEdit(original, {
      ...original,
      families: [
        { id: "smith", name: "Smith family", memberIds: ["m", "d"] },
        { id: "dup", name: "Duplicate", memberIds: ["m", "h"] },
      ],
    });
    expect(edited.families).toEqual([{ id: "smith", name: "Smith family", memberIds: ["m", "d"] }]);
    const history = replaceSavedGame([original, other], edited);
    expect(history.find((game) => game.id === "other")?.families).toEqual(other.families);
    const settlement = settleWithFamilies(seatsFromSaved(edited), edited.families ?? []);
    expect(settlement.payments.map((payment) => `${payment.fromName} pays ${payment.toName} ${payment.amountCents}`)).toEqual([
      "Hugo pays Smith family 500",
    ]);
    expect(settlementShareLines(settlement).some((line) => line.text.includes("Smith family"))).toBe(true);
  });
});

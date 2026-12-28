import { describe, expect, it } from "vitest";
import { seatsFromSaved } from "./game";
import { formatSignedStake, formatStake, isRealMoney } from "./money";
import { settleWithFamilies, settlementForShare, settlementShareLines, type Settlement } from "./settle";
import { setSavedGameMoney } from "./standings";
import type { SavedGame } from "../types";

describe("play money", () => {
  it("treats a missing flag as real money", () => {
    expect(isRealMoney({})).toBe(true);
    expect(isRealMoney({ realMoney: true })).toBe(true);
    expect(isRealMoney({ realMoney: false })).toBe(false);
  });

  it("formats play-money nets without a dollar sign", () => {
    expect(formatStake(2000, false)).toBe("20 pts");
    expect(formatSignedStake(500, false)).toBe("+5 pts");
    expect(formatStake(2000, true)).toBe("$20.00");
  });

  it("skips settlement lines when the night is play money", () => {
    const result = {
      payments: [{ id: "p", fromId: "h", fromName: "Hugo", toId: "m", toName: "Mom", amountCents: 500, kind: "table" }],
      groups: [],
    } as unknown as Settlement;
    expect(settlementForShare(false, result)).toEqual([]);
    expect(settlementForShare(true, result)).toEqual(settlementShareLines(result));
  });

  it("computes settlement from stored chips after a past game is switched to real money", () => {
    const game: SavedGame = {
      id: "night",
      savedAt: "2026-12-21T22:00:00.000Z",
      buyInCents: 2000,
      sbCents: 10,
      bbCents: 25,
      realMoney: false,
      families: [],
      players: [
        { id: "h", name: "Hugo", color: "#3b82f6", paidCash: false, buyInCents: 2000, finalCents: 2500 },
        { id: "s", name: "Sarah", color: "#22c55e", paidCash: false, buyInCents: 2000, finalCents: 1500 },
      ],
    };
    const switched = setSavedGameMoney([game], "night", true)[0]!;
    const result = settleWithFamilies(seatsFromSaved(switched), switched.families ?? []);
    expect(isRealMoney(switched)).toBe(true);
    expect(result.payments.map((payment) => `${payment.fromName} pays ${payment.toName} ${payment.amountCents}`)).toEqual([
      "Sarah pays Hugo 500",
    ]);
    expect(settlementForShare(true, result).length).toBeGreaterThan(0);
    expect(settlementForShare(false, result)).toEqual([]);
  });
});

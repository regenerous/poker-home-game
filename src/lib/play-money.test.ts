import { describe, expect, it } from "vitest";
import { seatsFromSaved } from "./game";
import { formatSignedStake, formatStake, isRealMoney } from "./money";
import { leaderboardShareText, resultMeta } from "./leaderboard";
import { settleWithFamilies, settlementForShare, settlementShareLines, type Settlement } from "./settle";
import { setSavedGameMoney } from "./standings";
import type { SavedGame } from "../types";

describe("play money", () => {
  it("treats a missing flag as real money", () => {
    expect(isRealMoney({})).toBe(true);
    expect(isRealMoney({ realMoney: true })).toBe(true);
    expect(isRealMoney({ realMoney: false })).toBe(false);
  });

  it("formats play-money amounts in the same dollars as cash games", () => {
    expect(formatStake(2000)).toBe("$20.00");
    expect(formatSignedStake(500)).toBe("+$5.00");
    expect(formatSignedStake(-500)).toBe("\u2212$5.00");
    expect(resultMeta(2000, null, new Date())).toBe("$20.00 buy-in");
    const text = leaderboardShareText(
      [
        { id: "h", name: "Hugo", color: "#3b82f6", buyInCents: 2000, finalCents: 2500 },
        { id: "s", name: "Sarah", color: "#22c55e", buyInCents: 2000, finalCents: 1500 },
      ],
      "Dec 21, 2026 at 9:30 PM",
      false,
    );
    expect(text).toContain("Play money");
    expect(text).toContain("+$5.00");
    expect(text).toContain("bought in: $20.00");
    expect(text).not.toContain("pts");
    expect(text).not.toMatch(/pays/i);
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

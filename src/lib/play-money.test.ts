import { describe, expect, it } from "vitest";
import { formatSignedStake, formatStake, isRealMoney } from "./money";
import { settlementForShare, settlementShareLines, type Settlement } from "./settle";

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
});

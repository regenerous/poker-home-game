import { describe, expect, it } from "vitest";
import { buyInBigBlinds, formatMoney, formatSigned, parseDollarsToCents, smallBlindOfBigBlind } from "./money";

describe("money", () => {
  it("formats cents without floating point", () => {
    expect(formatMoney(0)).toBe("$0.00");
    expect(formatMoney(10)).toBe("$0.10");
    expect(formatMoney(25)).toBe("$0.25");
    expect(formatMoney(1150)).toBe("$11.50");
    expect(formatMoney(14000)).toBe("$140.00");
    expect(formatMoney(-1250)).toBe("-$12.50");
  });

  it("signs winnings the way the standings do", () => {
    expect(formatSigned(2250)).toBe("+$22.50");
    expect(formatSigned(-1000)).toBe("\u2212$10.00");
    expect(formatSigned(0)).toBe("$0.00");
  });

  it("parses typed dollars into integer cents", () => {
    expect(parseDollarsToCents("20")).toBe(2000);
    expect(parseDollarsToCents("$20.00")).toBe(2000);
    expect(parseDollarsToCents("0.1")).toBe(10);
    expect(parseDollarsToCents("0.10")).toBe(10);
    expect(parseDollarsToCents("11.50")).toBe(1150);
    expect(parseDollarsToCents("20.555")).toBeNull();
    expect(parseDollarsToCents("")).toBeNull();
    expect(parseDollarsToCents("abc")).toBeNull();
    expect(parseDollarsToCents(".1")).toBe(10);
    expect(parseDollarsToCents(".05")).toBe(5);
    expect(parseDollarsToCents("1.")).toBe(100);
    expect(parseDollarsToCents("5")).toBe(500);
    expect(parseDollarsToCents("$1,250.50")).toBe(125050);
    expect(parseDollarsToCents("1,000")).toBe(100000);
  });

  it("describes a buy-in and the blinds in big blinds", () => {
    expect(buyInBigBlinds(1000, 10)).toBe("= 100 big blinds");
    expect(buyInBigBlinds(1000, 15)).toBe("= 66.7 big blinds");
    expect(buyInBigBlinds(10, 10)).toBe("= 1 big blind");
    expect(buyInBigBlinds(1000, 0)).toBeNull();
    expect(smallBlindOfBigBlind(5, 10)).toBe("Small blind is ½ BB, big blind is 1 BB");
    expect(smallBlindOfBigBlind(10, 25)).toBe("Small blind is ⅖ BB, big blind is 1 BB");
    expect(smallBlindOfBigBlind(5, 0)).toBeNull();
  });

  it("keeps the classic float trap in cents", () => {
    // $0.10 + $0.20 must be $0.30, not 0.30000000000000004 dollars.
    expect(10 + 20).toBe(30);
    expect(formatMoney(10 + 20)).toBe("$0.30");
  });
});

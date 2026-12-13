import { describe, expect, it } from "vitest";
import { calibrateWeightCg, countFromWeight, formatGrams, parseGramsToCg } from "./weight";

describe("chip weight", () => {
  it("keeps hundredths of a gram", () => {
    expect(parseGramsToCg("13.5")).toBe(1350);
    expect(parseGramsToCg("13.50")).toBe(1350);
    expect(parseGramsToCg("13.555")).toBeNull();
    expect(formatGrams(1350)).toBe("13.50");
  });

  it("averages a pile instead of trusting one chip", () => {
    expect(calibrateWeightCg(20, 27000)).toBe(1350);
    expect(calibrateWeightCg(10, 13505)).toBe(1351);
    expect(calibrateWeightCg(0, 1000)).toBeNull();
  });

  it("rounds to a count and flags a leftover bigger than a quarter chip", () => {
    const each = 1000;
    expect(countFromWeight(2000, each)).toEqual({ count: 2, remainderCg: 0, uncertain: false });
    expect(countFromWeight(2200, each)).toEqual({ count: 2, remainderCg: 200, uncertain: false });
    expect(countFromWeight(2300, each).uncertain).toBe(true);
    expect(countFromWeight(2300, each).count).toBe(2);
    expect(countFromWeight(2700, each)).toMatchObject({ count: 3, uncertain: true });
    expect(countFromWeight(2800, each).uncertain).toBe(false);
    expect(countFromWeight(0, each).count).toBe(0);
  });
});
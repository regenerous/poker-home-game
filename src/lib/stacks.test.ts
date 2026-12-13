import { describe, expect, it } from "vitest";
import { defaultChipSet, valueCents } from "./chips";
import { buildStack, maxPerPlayer, parseStackCount, stackMoneyStatus, stackValue, type StackChip } from "./stacks";

function homeChips(opts?: { pink?: boolean; unit?: "cents" | "dollars" }): StackChip[] {
  const set = defaultChipSet();
  set.unit = opts?.unit ?? "cents";
  return set.chips.map((c) => ({
    id: c.id,
    name: c.name,
    label: c.label,
    valueCents: valueCents(c.label, set.unit),
    owned: c.owned,
    included: c.id === "pink" ? opts?.pink !== false : c.included,
  }));
}

describe("chip values", () => {
  it("treats the printed number as cents or as dollars", () => {
    expect(valueCents(1, "cents")).toBe(1);
    expect(valueCents(25, "cents")).toBe(25);
    expect(valueCents(100, "cents")).toBe(100);
    expect(valueCents(1, "dollars")).toBe(100);
    expect(valueCents(5, "dollars")).toBe(500);
    expect(valueCents(1000, "dollars")).toBe(100_000);
  });
});

describe("per-player quantity", () => {
  it("stops one more chip from taking more than the box holds", () => {
    expect(maxPerPlayer(100, 5)).toBe(20);
    expect(maxPerPlayer(50, 6)).toBe(8);
    expect(maxPerPlayer(100, 6)).toBe(16);
    expect(maxPerPlayer(50, 5)).toBe(10);
    expect(maxPerPlayer(50, 0)).toBe(0);
    expect(maxPerPlayer(0, 5)).toBe(0);
  });

  it("clamps a typed count and keeps the previous value when the text is empty or invalid", () => {
    expect(parseStackCount("7", 15, 20)).toBe(7);
    expect(parseStackCount("08", 15, 20)).toBe(8);
    expect(parseStackCount("0", 15, 20)).toBe(0);
    expect(parseStackCount("25", 15, 20)).toBe(20);
    expect(parseStackCount("9999999999999999999", 15, 20)).toBe(15);
    expect(parseStackCount("", 15, 20)).toBe(15);
    expect(parseStackCount("  ", 15, 20)).toBe(15);
    expect(parseStackCount("1.5", 15, 20)).toBe(15);
    expect(parseStackCount("-3", 4, 20)).toBe(4);
    expect(parseStackCount("nope", 4, 20)).toBe(4);
    expect(parseStackCount(String(maxPerPlayer(50, 6)), 1, maxPerPlayer(50, 6))).toBe(8);
  });
});

describe("starting stacks", () => {
  it("deals the approved $20 stack for 5 players in cents mode", () => {
    const chips = homeChips();
    const plan = buildStack(2000, 5, chips);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.counts).toEqual({
      white: 15,
      red: 17,
      green: 8,
      blue: 8,
      black: 8,
      pink: 1,
      yellow: 0,
    });
    expect(plan.reservePerPlayer).toBe(2);
    expect(plan.chipCount).toBe(57);
    expect(stackValue(plan.counts, chips)).toBe(2000);
    expect(plan.totalCents).toBe(2000);
    for (const chip of chips) {
      expect((plan.counts[chip.id] ?? 0) * 5).toBeLessThanOrEqual(chip.owned);
    }
  });

  it("cannot make $20 for 5 players without pink, and tops out at $18.70", () => {
    const chips = homeChips({ pink: false });
    const plan = buildStack(2000, 5, chips);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.maxCents).toBe(1870);
    expect(plan.includeChipId).toBe("pink");
    expect(plan.suggestion).toMatch(/Pink/);
    expect(plan.suggestion).toMatch(/\$18\.70/);
    // The full equal split of white through black.
    const max =
      20 * 1 + // white
      20 * 5 + // red
      10 * 25 + // green
      10 * 50 + // blue
      10 * 100; // black
    expect(max).toBe(1870);
  });

  it("does not use an excluded chip", () => {
    const plan = buildStack(2000, 5, homeChips());
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.counts.yellow).toBe(0);
  });

  it("relaxes the rebuy reserve when holding chips back makes the buy-in impossible", () => {
    const chips: StackChip[] = [
      { id: "white", name: "White", label: 1, valueCents: 1, owned: 100, included: true },
    ];
    const plan = buildStack(100, 1, chips);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.counts.white).toBe(100);
    expect(plan.reservePerPlayer).toBe(0);
  });

  it("reports a clear max when there are not enough chips", () => {
    const chips: StackChip[] = [
      { id: "white", name: "White", label: 1, valueCents: 1, owned: 10, included: true },
    ];
    const plan = buildStack(100, 2, chips);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    // 5 whites each is the equal split.
    expect(plan.maxCents).toBe(5);
  });

  it("deals an exact dollar-mode stack", () => {
    const chips: StackChip[] = [
      { id: "white", name: "White", label: 1, valueCents: valueCents(1, "dollars"), owned: 40, included: true },
    ];
    const plan = buildStack(500, 2, chips);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.counts.white).toBe(5);
    expect(stackValue(plan.counts, chips)).toBe(500);
  });

  it("names a short, over, or matching stack", () => {
    expect(stackMoneyStatus(800, 1000)).toEqual({ tone: "short", label: "$2.00 short" });
    expect(stackMoneyStatus(1150, 1000)).toEqual({ tone: "over", label: "$1.50 over" });
    expect(stackMoneyStatus(1000, 1000)).toEqual({ tone: "ok", label: "Matches buy-in ✓" });
  });

  it("is independent of input order", () => {
    const chips = homeChips().reverse();
    const plan = buildStack(2000, 5, chips);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.counts.white).toBe(15);
    expect(plan.counts.pink).toBe(1);
  });
});
